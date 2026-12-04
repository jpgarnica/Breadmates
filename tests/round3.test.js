import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSeedPlan } from '../scripts/seedPlan.js'
import { activityRows, billRowMonthLabel, isSettled, monthSummary } from '../src/lib/activity.js'
import { alertsFor } from '../src/lib/alerts.js'
import { todayISO } from '../src/lib/bills.js'
import { dayDiff, groupLabel } from '../src/lib/dates.js'
import { DEMO_TODAY_ISO, demoStamp, demoToday } from '../src/lib/demoClock.js'
import { homeNumbers, pairBalances } from '../src/lib/home.js'
import { hasUnread, isUnreadForMe, thread, threadList, validateMessage } from '../src/lib/messages.js'
import { ROOMMATES } from '../src/lib/roommates.js'
import { buyPreview, buyShares, forText, isForEveryone, itemPeople, shoppingCategory, whoLabel } from '../src/lib/shopping.js'
import { calendarMonthFor, previousMonthKey, monthKeyOf } from '../src/lib/insights.js'

const [JUAN, ANTHONY, RANIA, MAAZ, ABDULLAH] = ROOMMATES
const ids = Object.fromEntries(ROOMMATES.map((n) => [n, `u-${n.toLowerCase()}`]))
const memberIds = ROOMMATES.map((n) => ids[n])
const nameOf = (id) => ROOMMATES.find((n) => ids[n] === id)
const plan = buildSeedPlan({ householdId: 'h1', ids }) // no `now`: the plan uses the demo clock
const iso = (v) => todayISO(new Date(v))
const me = ids[JUAN]
const home = (extra = {}) => homeNumbers({ meId: me, memberIds, expenses: plan.expenses, shares: plan.shares, payments: plan.payments, bills: plan.billsWithPaid, today: todayISO(), ...extra })

test('demo clock: today is Monday Nov 30 2026 by default, with an override', () => {
  assert.equal(DEMO_TODAY_ISO, '2026-11-30')
  const t = demoToday()
  assert.equal(todayISO(t), '2026-11-30')
  assert.equal(t.getDay(), 1, 'Monday')
  assert.equal(t.getHours(), 12, 'local noon')
  assert.equal(todayISO(), '2026-11-30', 'bill helpers use the demo clock')
  assert.equal(iso(demoStamp()), '2026-11-30', 'new records are stamped on the demo day')
  process.env.VITE_DEMO_TODAY = '2026-12-24'
  assert.equal(todayISO(demoToday()), '2026-12-24')
  process.env.VITE_DEMO_TODAY = 'real'
  assert.equal(Math.abs(demoToday().getTime() - Date.now()) < 5000, true)
  delete process.env.VITE_DEMO_TODAY
  assert.equal(todayISO(demoToday()), '2026-11-30')
})

test('labels follow the demo clock: Today, Yesterday, Nov 28, and 5 whole days means Settled up', () => {
  assert.equal(groupLabel(plan.expenses.find((e) => e.description === 'Pizza night').created_at), 'Today')
  assert.equal(groupLabel(plan.expenses.find((e) => e.description === 'Kroger groceries').created_at), 'Yesterday')
  assert.equal(groupLabel(plan.expenses.find((e) => e.description === 'HEB weekly groceries').created_at), 'Nov 28')
  assert.equal(isSettled(plan.expenses.find((e) => e.description === 'Paper towels and dish soap').created_at), false) // 3 days
  assert.equal(isSettled(plan.expenses.find((e) => e.description === 'Costco run').created_at), true) // 9 days
})

test('seed dates are offsets from demo today (Nov 30): the date table', () => {
  const expected = {
    'Pizza night': ['2026-11-30', 0],
    'Movie night snacks': ['2026-11-29', 1],
    'Kroger groceries': ['2026-11-29', 1],
    'HEB weekly groceries': ['2026-11-28', 2],
    'Paper towels and dish soap': ['2026-11-27', 3],
    'Costco run': ['2026-11-21', 9],
    'Trader Joe’s groceries': ['2026-11-16', 14],
  }
  for (const [name, [date, offset]] of Object.entries(expected)) {
    const e = plan.expenses.find((x) => x.description === name)
    assert.equal(iso(e.created_at), date, name)
    assert.equal(dayDiff(e.created_at, demoToday()), offset, name)
  }
  const due = (n) => plan.billsWithPaid.filter((b) => b.name === n).map((b) => b.due_date).sort()
  assert.ok(due('Utilities').includes('2026-11-29'), 'Utilities due Nov 29, 1 day overdue')
  assert.ok(due('Rent').includes('2026-12-04'), 'Rent due Dec 4')
  assert.ok(due('Internet').includes('2026-12-09'), 'Internet due Dec 9')
  const cur = (n) => plan.billsWithPaid.find((b) => b.name === n && b.due_date === due(n).pop())
  assert.deepEqual([cur('Utilities').paidIds.length, cur('Rent').paidIds.length, cur('Internet').paidIds.length], [4, 3, 2])
  assert.equal(cur('Utilities').paidIds.includes(me), false)
  assert.equal(cur('Rent').paidIds.includes(me), true)
  // history bills are for October and September, due on their own due dates
  assert.deepEqual(due('Rent').slice(0, 2), ['2026-09-01', '2026-10-01'])
  assert.deepEqual(due('Internet').slice(0, 2), ['2026-09-10', '2026-10-10'])
})

test('Home total is $30.96 before and after paying Utilities (it is You owe minus Owed to you); the month is November', () => {
  assert.equal(home().total, 3096)
  const paid = plan.billsWithPaid.map((b) => (b.name === 'Utilities' && b.due_date === '2026-11-29' ? { ...b, paidIds: [...b.paidIds, me] } : b))
  assert.equal(home({ bills: paid }).total, 3096)
  const rows = activityRows({ expenses: plan.expenses, bills: paid, memberIds })
  const row = rows.find((r) => r.kind === 'bill' && r.bill.due_date === '2026-11-29')
  assert.equal(row.name, 'Utilities paid')
  assert.equal(billRowMonthLabel(row.bill), 'November bill paid')
  assert.equal(iso(row.date + 'T12:00:00'), '2026-11-29')
  const nov = monthSummary(rows, plan.shares, me, memberIds, monthKeyOf(demoToday()))
  assert.ok(nov.total > 0)
  const oct = previousMonthKey('2026-11'), sep = previousMonthKey(oct)
  assert.ok(monthSummary(rows, plan.shares, me, memberIds, oct).total > 0 && monthSummary(rows, plan.shares, me, memberIds, sep).total > 0)
  assert.ok(nov.categories.some((c) => c.change !== null), 'November vs October percentages are real numbers')
})

test('calendar month: December shows because Rent and Internet are due there; the alerts come from the demo clock', () => {
  assert.deepEqual(calendarMonthFor(plan.billsWithPaid.filter((b) => b.due_date >= '2026-11-29'), demoToday()), { year: 2026, month: 12 })
  const a = alertsFor({ bills: plan.billsWithPaid, userId: me, memberIds, today: todayISO() })
  assert.deepEqual(a.alerts.map((x) => x.title), ['Utilities is 1 day overdue', 'Internet is due in 9 days'])
  assert.equal(a.hasOverdue, true)
})

test('shopping seed: To buy items and who they are for', () => {
  const toBuy = plan.shopping.filter((i) => !i.bought)
  assert.deepEqual(toBuy.map((i) => i.name).sort(), ['Baby Oil', 'Dish Soap', 'Protein Powder', 'Toilet Paper'])
  assert.equal(plan.shopping.some((i) => /coffee filters/i.test(i.name)), false)
  const by = (n) => plan.shopping.find((i) => i.name === n)
  assert.equal(by('Dish Soap').added_by, ids[RANIA])
  assert.equal(by('Toilet Paper').added_by, ids[MAAZ])
  assert.equal(by('Protein Powder').added_by, ids[ANTHONY])
  assert.equal(by('Baby Oil').added_by, ids[MAAZ])
  assert.equal(isForEveryone(itemPeople(by('Dish Soap'), memberIds), memberIds), true)
  assert.deepEqual(itemPeople(by('Protein Powder'), memberIds), [ids[ANTHONY]])
  assert.deepEqual([...itemPeople(by('Baby Oil'), memberIds)].sort(), [ids[MAAZ], ids[ABDULLAH]].sort())
  assert.equal(forText({ people: itemPeople(by('Protein Powder'), memberIds), memberIds, nameOf }), 'for Anthony')
  assert.equal(forText({ people: itemPeople(by('Dish Soap'), memberIds), memberIds, nameOf }), 'for everyone')
  assert.equal(forText({ people: itemPeople(by('Baby Oil'), memberIds), memberIds, nameOf }), 'for Maaz, Abdullah')
  assert.equal(plan.shopping.filter((i) => i.bought).length, 2)
  // an item with no "for" list is for everyone
  assert.equal(itemPeople({ for_user_ids: null }, memberIds).length, 5)
})

test('add step label: Just for you, You and Maaz, You, Maaz and Abdullah, Everyone', () => {
  const label = (sel) => whoLabel({ selectedIds: sel, meId: me, memberIds, nameOf })
  assert.equal(label([me]), 'Just for you')
  assert.equal(label([me, ids[MAAZ]]), 'You and Maaz')
  assert.equal(label([me, ids[MAAZ], ids[ABDULLAH]]), 'You, Maaz and Abdullah')
  assert.equal(label(memberIds), 'Everyone')
})

// A purchase becomes an expense through the same path as any expense. This mirrors buyShoppingItem's data.
function buy({ buyer, forNames, cents, name }) {
  const forIds = forNames.map((n) => ids[n])
  const { shares } = buyShares({ amountCents: cents, buyerId: ids[buyer], forIds })
  const expense = { id: `new-${name}`, paid_by: ids[buyer], amount_cents: cents, created_at: demoStamp(), description: name, category: shoppingCategory(name), source: 'shopping' }
  return { expense, shares: shares.map((s) => ({ expense_id: expense.id, user_id: s.userId, share_cents: s.cents })) }
}
const withPurchase = (p) => home({ expenses: [...plan.expenses, p.expense], shares: [...plan.shares, ...p.shares] })

test('buying: Juan buys Water $4.00 for Juan and Maaz, so Maaz owes Juan $2.00 and Home moves by exactly $2.00', () => {
  const p = buy({ buyer: JUAN, forNames: [JUAN, MAAZ], cents: 400, name: 'Water' })
  assert.deepEqual(p.shares.map((s) => [nameOf(s.user_id), s.share_cents]).sort(), [['Juan', 200], ['Maaz', 200]].sort())
  const before = home()
  const after = withPurchase(p)
  // The pair ledger: Maaz's balance with Juan moves $2.00 toward Juan.
  assert.equal(after.balances[ids[MAAZ]] - before.balances[ids[MAAZ]], 200)
  // Home uses ONE balance function that nets each pair. Juan already owes Maaz $18.68 from Kroger, so that debt shrinks to $16.68.
  assert.equal(before.owe - after.owe, 200)
  assert.equal(before.total - after.total, 200, 'the big number drops by $2.00')
  assert.equal(p.expense.source, 'shopping')
  assert.equal(iso(p.expense.created_at), '2026-11-30', 'dated Nov 30')
  assert.equal(shoppingCategory('Water'), 'household')
  assert.equal(shoppingCategory('Milk'), 'groceries')
})

test('buying: when nobody owes the buyer already, "Owed to you" goes up by the full $2.00 (Juan buys Water for Juan and Abdullah)', () => {
  const before = home()
  const after = withPurchase(buy({ buyer: JUAN, forNames: [JUAN, ABDULLAH], cents: 400, name: 'Water' }))
  assert.equal(after.owed - before.owed, 200)
  assert.equal(after.owe, before.owe)
})

test('buying: Rania buys Dish soap $10.00 for Everyone, so Juan owes $2.00 more', () => {
  const before = home()
  const after = withPurchase(buy({ buyer: RANIA, forNames: ROOMMATES, cents: 1000, name: 'Dish soap' }))
  assert.equal(after.owe - before.owe, 200)
  assert.equal(after.owed, before.owed)
})

test('buying: Anthony buys protein powder $40.00 for Anthony only, so no balance changes', () => {
  const p = buy({ buyer: ANTHONY, forNames: [ANTHONY], cents: 4000, name: 'Protein powder' })
  assert.equal(buyShares({ amountCents: 4000, buyerId: ids[ANTHONY], forIds: [ids[ANTHONY]] }).owes.length, 0)
  const before = home(), after = withPurchase(p)
  assert.deepEqual(after.balances, before.balances)
  assert.equal(after.total, before.total)
  assert.equal(buyPreview({ amountCents: 4000, buyerId: ids[ANTHONY], forIds: [ids[ANTHONY]], meId: me, nameOf }), 'Nobody owes anyone.')
})

test('buying: odd cents add up exactly ($10.00 across 3 people) and the preview reads right', () => {
  const { shares } = buyShares({ amountCents: 1000, buyerId: me, forIds: [ids[JUAN], ids[MAAZ], ids[RANIA]] })
  assert.equal(shares.reduce((s, x) => s + x.cents, 0), 1000)
  assert.deepEqual(shares.map((s) => s.cents).sort(), [333, 333, 334])
  assert.equal(buyPreview({ amountCents: 200, buyerId: me, forIds: [me, ids[MAAZ]], meId: me, nameOf }), 'Maaz owes you $1.00.')
  assert.equal(buyPreview({ amountCents: 400, buyerId: ids[RANIA], forIds: memberIds, meId: me, nameOf }).includes('You owe Rania $0.80'), true)
  assert.equal(buyPreview({ amountCents: 0, buyerId: me, forIds: [me], meId: me, nameOf }), 'Enter an amount to see who owes what.')
})

test('messages: seed, send rules, unread dot, and privacy', () => {
  assert.equal(plan.messages.length, 2)
  const toJuan = plan.messages.find((m) => m.recipient_id === me)
  assert.equal(toJuan.body, 'Can you grab dish soap tonight?')
  assert.equal(iso(toJuan.created_at), '2026-11-29')
  assert.equal(toJuan.read_at, null)
  const toMaaz = plan.messages.find((m) => m.recipient_id === ids[MAAZ])
  assert.equal(iso(toMaaz.created_at), '2026-11-28')
  assert.ok(toMaaz.read_at)
  assert.equal(hasUnread(plan.messages, me), true, 'Juan sees the dot')
  assert.equal(hasUnread(plan.messages, ids[MAAZ]), false)
  // empty and over-long messages cannot be sent
  assert.equal(validateMessage('   ').ok, false)
  assert.equal(validateMessage('').ok, false)
  assert.equal(validateMessage('a'.repeat(501)).ok, false)
  assert.equal(validateMessage('  PAY ME FOR THE TACOS  ').body, 'PAY ME FOR THE TACOS')
  // Juan sends to Rania: Rania sees it unread, opening the thread makes it read
  const sent = { id: 'm3', sender_id: me, recipient_id: ids[RANIA], body: 'PAY ME FOR THE TACOS', created_at: demoStamp(), read_at: null }
  const all = [...plan.messages, sent]
  assert.equal(hasUnread(all, ids[RANIA]), true)
  assert.equal(threadList(all, ids[RANIA], [ids[JUAN]])[0].unread, true)
  const opened = all.map((m) => (isUnreadForMe(m, ids[RANIA]) ? { ...m, read_at: demoStamp() } : m))
  assert.equal(hasUnread(opened, ids[RANIA]), false)
  // a user cannot read someone else's thread
  assert.deepEqual(thread(all, ids[ANTHONY], ids[JUAN]), [])
  assert.deepEqual(thread(all, ids[MAAZ], ids[RANIA]), [])
  assert.equal(thread(all, ids[MAAZ], ids[JUAN]).length, 1, 'Maaz only sees his own thread with Juan')
  assert.equal(thread(all, me, ids[RANIA]).length, 2, 'Juan and Rania: her message and his reply')
})
