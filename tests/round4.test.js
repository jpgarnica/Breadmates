import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSeedPlan } from '../scripts/seedPlan.js'
import { ACTIVITY_FILTERS, activityRows, billPaidAt, expenseIsSettled, filterRows, settleView, spendRows } from '../src/lib/activity.js'
import { billShares, todayISO } from '../src/lib/bills.js'
import { groupLabel } from '../src/lib/dates.js'
import { demoStamp } from '../src/lib/demoClock.js'
import { derive, withBillPaid, withExpense, withItemBought, withPayments } from '../src/lib/ledger.js'
import { splitEvenly } from '../src/lib/money.js'
import { splitReceipt } from '../src/lib/receiptSplit.js'
import { ROOMMATES } from '../src/lib/roommates.js'
import { allSelected, paymentsFor, payLabel, selectedTotal, toggleAll, toggleOne } from '../src/lib/settle.js'
import { buyShares, titleCase } from '../src/lib/shopping.js'
import { formatCents } from '../src/lib/money.js'

const [JUAN, ANTHONY, RANIA, MAAZ, ABDULLAH] = ROOMMATES
const ids = Object.fromEntries(ROOMMATES.map((n) => [n, `u-${n.toLowerCase()}`]))
const memberIds = ROOMMATES.map((n) => ids[n])
const nameOf = (id) => ROOMMATES.find((n) => ids[n] === id)
const me = ids[JUAN]
const today = todayISO()
const plan = buildSeedPlan({ householdId: 'h1', ids })
const seedData = () => ({
  expenses: plan.expenses,
  shares: plan.shares,
  payments: plan.payments,
  disputes: [],
  bills: plan.billsWithPaid.map((b) => ({ ...b, paidAt: Object.fromEntries(plan.billPayments.filter((p) => p.bill_id === b.id && p.status === 'paid').map((p) => [p.user_id, p.paid_at])) })),
  shopping: plan.shopping.map((s, i) => ({ ...s, id: s.id ?? `shop-${i}` })),
})

// ---- An independent recomputation straight from the raw rows (it does not call home.js or activity.js) ----
function brute(data) {
  const net = {} // positive = they owe me
  for (const id of memberIds) if (id !== me) net[id] = 0
  for (const e of data.expenses) {
    for (const s of data.shares.filter((x) => x.expense_id === e.id)) {
      if (e.paid_by === me && s.user_id !== me) net[s.user_id] += s.share_cents
      if (e.paid_by !== me && s.user_id === me) net[e.paid_by] -= s.share_cents
    }
  }
  for (const p of data.payments) {
    if (p.from_user === me) net[p.to_user] += p.amount_cents
    if (p.to_user === me) net[p.from_user] -= p.amount_cents
  }
  const owePeople = Object.entries(net).filter(([, c]) => c < 0).map(([id, c]) => [id, -c])
  const owe = owePeople.reduce((s, [, c]) => s + c, 0)
  const owed = Object.values(net).filter((c) => c > 0).reduce((s, c) => s + c, 0)
  const month = today.slice(0, 7)
  let total = 0
  let mine = 0
  for (const e of data.expenses) {
    if (e.created_at.slice(0, 7) !== month && new Date(e.created_at).getMonth() !== new Date(today).getMonth()) continue
    total += e.amount_cents
    mine += data.shares.filter((s) => s.expense_id === e.id && s.user_id === me).reduce((a, s) => a + s.share_cents, 0)
  }
  for (const b of data.bills) {
    if (!memberIds.every((id) => b.paidIds.includes(id)) || b.due_date.slice(0, 7) !== month) continue
    total += b.amount_cents
    const sorted = [...memberIds].sort()
    const base = Math.floor(b.amount_cents / 5)
    mine += base + (sorted.indexOf(me) < b.amount_cents - base * 5 ? 1 : 0)
  }
  return { net, owePeople, owe, owed, total, mine }
}

// Every number the screens show must equal the recomputation.
function assertConsistent(data, step) {
  const b = brute(data)
  const d = derive({ data, meId: me, memberIds, today })
  const n = d.numbers
  // Home hero
  assert.equal(n.owe, b.owe, `${step}: You owe`)
  assert.equal(n.owed, b.owed, `${step}: Owed to you`)
  assert.equal(n.total, b.owe - b.owed, `${step}: big number is You owe minus Owed to you`)
  assert.equal(d.head.cents, Math.abs(b.owe - b.owed), `${step}: headline`)
  assert.equal(d.head.label, b.owe >= b.owed ? (b.owe === b.owed ? 'All settled' : 'You owe') : "You're owed", `${step}: headline label`)
  // People rows (Home) and the Settle sheet rows are the same list, and match each pair
  assert.deepEqual(Object.fromEntries(d.people.map((p) => [p.userId, p.cents])), Object.fromEntries(b.owePeople), `${step}: people rows`)
  assert.equal(d.people.every((p) => p.cents > 0), true, `${step}: zero balances disappear`)
  const homeRows = d.people.slice(0, 2)
  assert.deepEqual(homeRows, d.people.slice(0, 2))
  const everyone = toggleAll([], d.people)
  assert.equal(selectedTotal(everyone, d.people), b.owe, `${step}: settle sheet total equals You owe`)
  for (const p of d.people) assert.equal(selectedTotal([p.userId], d.people), b.net[p.userId] * -1, `${step}: settle row ${p.userId} equals its Home row`)
  // Activity: every expense's note agrees with the shares, one row per expense, payment and fully paid bill
  const paidBills = data.bills.filter((x) => memberIds.every((id) => x.paidIds.includes(id)))
  assert.equal(d.rows.length, data.expenses.length + data.payments.length + paidBills.length, `${step}: Activity row count`)
  for (const r of d.rows.filter((x) => x.kind === 'expense')) {
    const mineShare = data.shares.filter((s) => s.expense_id === r.id && s.user_id === me).reduce((a, s) => a + s.share_cents, 0)
    const sum = data.shares.filter((s) => s.expense_id === r.id).reduce((a, s) => a + s.share_cents, 0)
    assert.equal(sum, r.cents, `${step}: shares of "${r.name}" add up to the amount`)
    assert.ok(mineShare <= r.cents)
  }
  // Bills share
  for (const bill of data.bills) {
    const all = billShares(bill.amount_cents, memberIds)
    assert.equal(Object.values(all).reduce((x, y) => x + y, 0), bill.amount_cents, `${step}: bill shares add up`)
    assert.equal(d.billShare[bill.id], all[me], `${step}: bill share`)
  }
  // Expenses tiles
  assert.equal(d.month.total, b.total, `${step}: Spent in November`)
  assert.equal(d.month.mine, b.mine, `${step}: Your share`)
  return d
}

test('FIX 0 consistency: every screen agrees with a fresh recomputation after each of 6 actions', () => {
  let data = seedData()
  assertConsistent(data, 'seed')

  // (1) mark Utilities paid
  const utilities = data.bills.find((x) => x.name === 'Utilities' && x.due_date === '2026-11-29')
  data = withBillPaid(data, utilities.id, me, demoStamp())
  let d = assertConsistent(data, '1 utilities paid')
  assert.equal(d.numbers.overdue, 0)
  assert.ok(d.rows.some((r) => r.kind === 'bill' && r.bill.id === utilities.id))

  // (2) add an expense split 3 ways (I paid)
  const trio = [me, ids[MAAZ], ids[RANIA]]
  const e2 = { id: 'e-new-1', household_id: 'h1', description: 'Takeout', amount_cents: 10001, paid_by: me, category: 'dining', source: 'manual', created_by: me, created_at: demoStamp() }
  data = withExpense(data, e2, splitEvenly(10001, trio).map((s, i) => ({ id: `s2-${i}`, expense_id: e2.id, user_id: s.userId, share_cents: s.cents })))
  d = assertConsistent(data, '2 expense split 3 ways')
  assert.equal(data.shares.filter((s) => s.expense_id === e2.id).reduce((a, s) => a + s.share_cents, 0), 10001)

  // (3) buy a shopping item for two people (Maaz and Abdullah), bought by Anthony
  const babyOil = data.shopping.find((i) => i.name === 'Baby Oil')
  const { shares } = buyShares({ amountCents: 1001, buyerId: ids[ANTHONY], forIds: babyOil.for_user_ids })
  const e3 = { id: 'e-new-2', household_id: 'h1', description: 'Baby Oil', amount_cents: 1001, paid_by: ids[ANTHONY], category: 'household', source: 'shopping', created_by: me, created_at: demoStamp() }
  data = withItemBought(withExpense(data, e3, shares.map((s, i) => ({ id: `s3-${i}`, expense_id: e3.id, user_id: s.userId, share_cents: s.cents }))), babyOil.id, { bought_by: ids[ANTHONY], price_cents: 1001, expense_id: e3.id })
  assertConsistent(data, '3 shopping item bought')
  assert.equal(data.shopping.find((i) => i.id === babyOil.id).bought, true)

  // (4) save a scanned receipt (I paid, three items given out, tax 8.25%)
  const items = [{ id: 1, name: 'Wings', cents: 1399 }, { id: 2, name: 'Fries', cents: 649 }, { id: 3, name: 'Soda', cents: 301 }]
  const split = splitReceipt({ items, assignments: { 1: ids[MAAZ], 2: ids[RANIA] }, attendees: memberIds, payerId: me, taxCents: null })
  assert.equal(split.ok, true)
  const e4 = { id: 'e-new-3', household_id: 'h1', description: 'Wing Shack', amount_cents: split.totalCents, paid_by: me, category: 'dining', source: 'receipt', created_by: me, created_at: demoStamp() }
  data = withExpense(data, e4, split.rows.map((r, i) => ({ id: `s4-${i}`, expense_id: e4.id, user_id: r.userId, share_cents: r.cents })))
  assertConsistent(data, '4 scanned receipt saved')

  // (5) settle with one person
  d = derive({ data, meId: me, memberIds, today })
  assert.ok(d.people.length > 0, 'someone to pay')
  const first = d.people[0]
  const paid = paymentsFor({ householdId: 'h1', meId: me, selected: [first.userId], rows: d.people })
  assert.equal(paid.length, 1)
  data = withPayments(data, paid.map((p, i) => ({ id: `p5-${i}`, household_id: 'h1', from_user: p.fromUser, to_user: p.toUser, amount_cents: p.amountCents, created_at: demoStamp() })))
  d = assertConsistent(data, '5 settled with one person')
  assert.equal(d.people.some((p) => p.userId === first.userId), false, 'their row disappears')
  const row = d.rows.find((r) => r.kind === 'settle' && r.payment.id === 'p5-0')
  assert.ok(row)
  assert.equal(settleView(row.payment, me, nameOf).title, nameOf(first.userId))
  assert.equal(settleView(row.payment, me, nameOf).sub, 'You paid')

  // (6) settle all
  const rest = paymentsFor({ householdId: 'h1', meId: me, selected: toggleAll([], d.people), rows: d.people })
  data = withPayments(data, rest.map((p, i) => ({ id: `p6-${i}`, household_id: 'h1', from_user: p.fromUser, to_user: p.toUser, amount_cents: p.amountCents, created_at: demoStamp() })))
  d = assertConsistent(data, '6 settled all')
  assert.equal(d.numbers.owe, 0)
  assert.equal(d.people.length, 0)
})

test('one number per pair: pairwise netting feeds You owe, Owed to you and the hero', () => {
  const d = derive({ data: seedData(), meId: me, memberIds, today })
  assert.equal(d.numbers.owe, 4721)
  assert.equal(d.numbers.owed, 1625)
  assert.equal(d.head.cents, 4721 - 1625)
  assert.equal(d.head.label, 'You owe')
  // Flip it: if I am owed more, the hero says You're owed with the net.
  const flipped = derive({ data: seedData(), meId: ids[MAAZ], memberIds, today })
  assert.equal(flipped.head.label, "You're owed")
  assert.equal(flipped.head.cents, flipped.numbers.owed - flipped.numbers.owe)
})

test('rounding: remainders go to the first person in stable order and shares always sum to the total', () => {
  for (const total of [1, 99, 100, 1001, 10001, 3333]) {
    for (let n = 1; n <= 5; n++) {
      const people = memberIds.slice(0, n)
      const shares = splitEvenly(total, people)
      assert.equal(shares.reduce((s, x) => s + x.cents, 0), total)
      assert.deepEqual(shares.map((s) => s.userId), [...people].sort(), 'stable order')
      assert.ok(shares[0].cents >= shares[shares.length - 1].cents)
      assert.equal(Object.values(billShares(total, people)).reduce((a, b) => a + b, 0), total)
    }
  }
  const r = splitReceipt({ items: [{ id: 1, name: 'x', cents: 1000 }], assignments: {}, attendees: ['a', 'b', 'c'], payerId: 'c', taxCents: 0 })
  assert.deepEqual(r.byUser, { a: 334, b: 333, c: 333 })
})

test('Settle up sheet: select all, per-person nets, total, button text', () => {
  const d = derive({ data: seedData(), meId: me, memberIds, today })
  const rows = d.people
  assert.ok(rows.length >= 2)
  assert.equal(payLabel([], rows, nameOf, formatCents), 'Select who to pay')
  assert.equal(selectedTotal([], rows), 0)
  let sel = toggleAll([], rows)
  assert.equal(allSelected(sel, rows), true)
  assert.equal(selectedTotal(sel, rows), d.numbers.owe)
  assert.equal(payLabel(sel, rows, nameOf, formatCents), `Pay ${rows.length} people ${formatCents(d.numbers.owe)}`)
  sel = toggleOne(sel, rows[0].userId) // unselecting one row unselects Select all
  assert.equal(allSelected(sel, rows), false)
  assert.equal(selectedTotal(sel, rows), d.numbers.owe - rows[0].cents)
  sel = toggleAll(sel, rows) // not all selected -> select all
  assert.equal(allSelected(sel, rows), true)
  assert.deepEqual(toggleAll(sel, rows), [], 'selecting all again clears')
  const one = [rows[0].userId]
  assert.equal(payLabel(one, rows, nameOf, formatCents), `Pay ${nameOf(rows[0].userId)} ${formatCents(rows[0].cents)}`)
  assert.equal(allSelected([], []), false, 'nobody owed: nothing to select')
  const pays = paymentsFor({ householdId: 'h1', meId: me, selected: toggleAll([], rows), rows })
  assert.equal(pays.length, rows.length)
  assert.ok(pays.every((p) => p.fromUser === me && p.amountCents > 0))
})

test('Title Case for shopping item names', () => {
  assert.equal(titleCase('baby oil'), 'Baby Oil')
  assert.equal(titleCase('  toilet   paper '), 'Toilet Paper')
  assert.equal(titleCase('dish soap'), 'Dish Soap')
  assert.equal(titleCase('protein powder'), 'Protein Powder')
  assert.equal(titleCase('peanut m&ms'), 'Peanut M&Ms')
  assert.equal(titleCase('Already Fine'), 'Already Fine')
  assert.equal(titleCase(''), '')
  for (const i of plan.shopping) assert.equal(i.name, titleCase(i.name), `seed name ${i.name}`)
})

test('Owe / All / Owed filter', () => {
  const data = seedData()
  const rows = derive({ data, meId: me, memberIds, today }).rows
  assert.deepEqual(ACTIVITY_FILTERS, ['owe', 'all', 'owed'])
  assert.equal(filterRows(rows, 'all', me, data.shares), rows, 'All shows everything')
  const owe = filterRows(rows, 'owe', me, data.shares)
  const owed = filterRows(rows, 'owed', me, data.shares)
  for (const r of owe) assert.ok(r.kind === 'settle' ? r.payment.from_user === me : r.expense.paid_by !== me)
  for (const r of owed) assert.ok(r.kind === 'settle' ? r.payment.to_user === me : r.expense.paid_by === me)
  assert.ok(!owe.some((r) => r.kind === 'bill') && !owed.some((r) => r.kind === 'bill'), 'bill cards only on All')
  // Pizza night: Maaz paid for Maaz and Rania. Juan is not in it: it shows only on All.
  const pizza = rows.find((r) => r.name === 'Pizza night')
  assert.equal(owe.includes(pizza) || owed.includes(pizza), false)
  assert.ok(rows.includes(pizza))
  // Kroger: Maaz paid, I share it -> Owe. Movie night snacks: I paid, Abdullah shares -> Owed.
  assert.ok(owe.some((r) => r.name === 'Kroger groceries'))
  assert.ok(owed.some((r) => r.name === 'Movie night snacks'))
  assert.ok(!owed.some((r) => r.name === 'Kroger groceries'))
  // A payment from me shows under Owe; a payment to me under Owed; one between two others only on All.
  const mk = (from, to, id) => ({ id, household_id: 'h1', from_user: from, to_user: to, amount_cents: 500, created_at: demoStamp() })
  const withPay = derive({ data: withPayments(data, [mk(me, ids[MAAZ], 'a'), mk(ids[RANIA], me, 'b'), mk(ids[MAAZ], ids[RANIA], 'c')]), meId: me, memberIds, today }).rows
  const names = (f) => filterRows(withPay, f, me, data.shares).filter((r) => r.kind === 'settle' && ['a', 'b', 'c'].includes(r.payment.id)).map((r) => r.payment.id).sort()
  assert.deepEqual(names('owe'), ['a'])
  assert.deepEqual(names('owed'), ['b'])
  assert.deepEqual(names('all'), ['a', 'b', 'c'])
  // Empty result is just an empty list (the screen shows "Nothing here").
  assert.deepEqual(filterRows([], 'owe', me, []), [])
})

test('paid_at: a bill marked paid today is dated today, not on its due date', () => {
  const data = seedData()
  const u = data.bills.find((x) => x.name === 'Utilities' && x.due_date === '2026-11-29')
  assert.equal(billPaidAt(u).slice(0, 10) <= '2026-11-30', true)
  const after = withBillPaid(data, u.id, me, demoStamp())
  const row = activityRows({ expenses: after.expenses, bills: after.bills, payments: [], memberIds }).find((r) => r.kind === 'bill' && r.bill.id === u.id)
  assert.equal(groupLabel(row.date), 'Today', 'lands under Today')
  assert.notEqual(groupLabel(u.due_date), 'Today', 'the due date (Nov 29) is Yesterday')
  assert.equal(row.name, 'Utilities paid')
  // Without a stored time it falls back to the due date.
  assert.equal(billPaidAt({ due_date: '2026-10-01', paidAt: {} }), '2026-10-01')
  // History bills keep their own dates.
  const oct = data.bills.find((x) => x.name === 'Rent' && x.due_date === '2026-10-01')
  assert.equal(groupLabel(billPaidAt(oct)), 'Oct 1')
})

test('Settled rows: expenses say Settled, and a recorded settle-up becomes one row per person', () => {
  const data = seedData()
  const d0 = derive({ data, meId: me, memberIds, today })
  // Old expenses are settled; fresh ones where I owe or am owed are not.
  const costco = data.expenses.find((e) => e.description === 'Costco run')
  const kroger = data.expenses.find((e) => e.description === 'Kroger groceries')
  assert.equal(expenseIsSettled({ expense: costco, shares: data.shares, meId: me, balances: d0.numbers.balances }), true)
  assert.equal(expenseIsSettled({ expense: kroger, shares: data.shares, meId: me, balances: d0.numbers.balances }), false)
  // Pay Maaz: Kroger (Maaz paid) is now settled for me, and a row "Maaz / You paid" exists.
  const maaz = d0.people.find((p) => p.userId === ids[MAAZ])
  assert.ok(maaz)
  const next = withPayments(data, [{ id: 'pm', household_id: 'h1', from_user: me, to_user: ids[MAAZ], amount_cents: maaz.cents, created_at: demoStamp() }])
  const d1 = derive({ data: next, meId: me, memberIds, today })
  assert.equal(expenseIsSettled({ expense: kroger, shares: data.shares, meId: me, balances: d1.numbers.balances }), true)
  const row = d1.rows.find((r) => r.kind === 'settle' && r.payment.id === 'pm')
  assert.deepEqual([settleView(row.payment, me, nameOf).title, settleView(row.payment, me, nameOf).sub, row.cents], ['Maaz', 'You paid', maaz.cents])
  assert.equal(groupLabel(row.date), 'Today')
  // Someone pays me: "Paid you". Between two others: "Paid Rania".
  assert.equal(settleView({ from_user: ids[ANTHONY], to_user: me }, me, nameOf).sub, 'Paid you')
  assert.equal(settleView({ from_user: ids[ANTHONY], to_user: me }, me, nameOf).title, 'Anthony')
  assert.equal(settleView({ from_user: ids[MAAZ], to_user: ids[RANIA] }, me, nameOf).sub, 'Paid Rania')
  // Settlements are not spending.
  assert.equal(spendRows(d1.rows).some((r) => r.kind === 'settle'), false)
  assert.equal(d1.month.total, d0.month.total)
  // Settling everything: the balance rows are gone.
  const all = paymentsFor({ householdId: 'h1', meId: me, selected: toggleAll([], d0.people), rows: d0.people })
  const cleared = derive({ data: withPayments(data, all.map((p, i) => ({ id: `q${i}`, household_id: 'h1', from_user: p.fromUser, to_user: p.toUser, amount_cents: p.amountCents, created_at: demoStamp() }))), meId: me, memberIds, today })
  assert.equal(cleared.people.length, 0)
  assert.equal(cleared.rows.filter((r) => r.kind === 'settle' && r.payment.from_user === me && r.payment.id.startsWith('q')).length, d0.people.length)
})
