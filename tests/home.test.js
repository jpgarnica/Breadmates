import test from 'node:test'
import assert from 'node:assert/strict'
import { headline, homeNumbers, overdueBills, pairBalances } from '../src/lib/home.js'
import { splitReceipt, taxFor } from '../src/lib/receiptSplit.js'
import { billShares } from '../src/lib/bills.js'
import { calendarWeeks, categoryChanges, myShareInMonth, billState } from '../src/lib/insights.js'
import { groupLabel } from '../src/lib/dates.js'

const ME = 'juan'
const IDS = ['abdullah', 'anthony', 'juan', 'maaz', 'rania']
const exp = (id, paid_by, cents) => ({ id, paid_by, amount_cents: cents, created_at: '2026-11-20T12:00:00Z', category: 'groceries' })
const sh = (expense_id, user_id, share_cents) => ({ expense_id, user_id, share_cents })

// Maaz paid 80.00 split 5 ways (I owe 16.00). Anthony paid 100.00 split 4 ways without me. I paid 54.05 split with Rania (she owes 27.03... see below).
const expenses = [exp('e1', 'maaz', 8000), exp('e2', 'anthony', 2500), exp('e3', 'juan', 5405)]
const shares = [
  ...IDS.map((u) => sh('e1', u, 1600)),
  sh('e2', 'juan', 1250), sh('e2', 'anthony', 1250),
  sh('e3', 'juan', 2703), sh('e3', 'rania', 2702),
]
const bills = [
  { id: 'b1', name: 'Electric', amount_cents: 13500, due_date: '2026-11-29', paidIds: ['abdullah', 'anthony', 'maaz', 'rania'] }, // overdue, I have not paid
  { id: 'b2', name: 'Rent', amount_cents: 300000, due_date: '2026-12-04', paidIds: ['juan'] }, // upcoming and paid by me
  { id: 'b3', name: 'Internet', amount_cents: 7000, due_date: '2026-12-09', paidIds: [] }, // upcoming, unpaid
  { id: 'b4', name: 'Water', amount_cents: 5000, due_date: '2026-11-01', paidIds: IDS }, // long overdue but paid by everyone
]
const base = { meId: ME, memberIds: IDS, expenses, shares, payments: [], bills, today: '2026-11-30' }

test('1. hero total = owe - owed (the overdue share only feeds the red card)', () => {
  const n = homeNumbers(base)
  assert.equal(n.owe, 1600 + 1250) // Maaz 16.00 and Anthony 12.50
  assert.equal(n.owed, 2702) // Rania owes 27.02
  assert.equal(n.overdue, 2700) // my share of Electric: 135.00 / 5
  assert.equal(n.total, n.owe - n.owed)
  assert.equal(n.total, 2850 - 2702)
})

test('2. paid bills and upcoming bills are excluded from the overdue figure', () => {
  const late = overdueBills({ bills, meId: ME, today: '2026-11-30' })
  assert.deepEqual(late.map((b) => b.name), ['Electric'])
  // Pay Electric: nothing overdue is left.
  const paid = bills.map((b) => (b.id === 'b1' ? { ...b, paidIds: [...b.paidIds, ME] } : b))
  assert.equal(homeNumbers({ ...base, bills: paid }).overdue, 0)
  // An unpaid bill due tomorrow does not count until it is overdue.
  const soon = homeNumbers({ ...base, bills: [{ id: 'b9', name: 'Gas', amount_cents: 10000, due_date: '2026-12-01', paidIds: [] }] })
  assert.equal(soon.overdue, 0)
  const nextWeek = homeNumbers({ ...base, bills: [{ id: 'b9', name: 'Gas', amount_cents: 10000, due_date: '2026-12-01', paidIds: [] }], today: '2026-12-03' })
  assert.equal(nextWeek.overdue, 2000)
})

test('3. per-person balances add up to the Home figures', () => {
  const n = homeNumbers(base)
  const signed = Object.values(n.balances).reduce((a, b) => a + b, 0)
  assert.equal(signed, n.owed - n.owe)
  const positive = Object.values(n.balances).filter((c) => c > 0).reduce((a, b) => a + b, 0)
  const negative = -Object.values(n.balances).filter((c) => c < 0).reduce((a, b) => a + b, 0)
  assert.equal(positive, n.owed)
  assert.equal(negative, n.owe)
  assert.equal(n.iOwe.reduce((a, p) => a + p.cents, 0), n.owe)
  assert.deepEqual(n.iOwe.map((p) => p.userId), ['maaz', 'anthony']) // largest first
})

test('recorded payments reduce what is owed, and pair balances match the Activity amounts', () => {
  const bal = pairBalances({ meId: ME, expenses, shares, payments: [{ from_user: ME, to_user: 'maaz', amount_cents: 1600 }, { from_user: 'rania', to_user: ME, amount_cents: 1000 }] })
  assert.equal(bal.maaz, 0)
  assert.equal(bal.rania, 1702)
  assert.equal(bal.anthony, -1250)
})

test('headline flips the label and shows all settled', () => {
  assert.deepEqual(headline(4705), { label: 'You owe', cents: 4705, state: 'owe' })
  assert.deepEqual(headline(-1500), { label: "You're owed", cents: 1500, state: 'owed' })
  assert.deepEqual(headline(0), { label: 'All settled', cents: 0, state: 'settled' })
  // Owed more than owe + overdue: the sign flips.
  const n = homeNumbers({ ...base, bills: [], expenses: [exp('x', 'juan', 10000)], shares: IDS.map((u) => sh('x', u, 2000)) })
  assert.equal(headline(n.total).state, 'owed')
  assert.equal(n.total, -8000)
})

test('bill shares and states', () => {
  assert.equal(billShares(13500, IDS).juan, 2700)
  assert.equal(billState({ bill: bills[0], userId: ME, today: '2026-11-30' }), 'overdue')
  assert.equal(billState({ bill: bills[1], userId: ME, today: '2026-11-30' }), 'paid')
  assert.equal(billState({ bill: bills[2], userId: ME, today: '2026-11-30' }), 'upcoming')
})

// ---- Receipt splitting ----
const ITEMS = [
  { id: 1, name: 'Coca-Cola', cents: 300 },
  { id: 2, name: 'Lemonade', cents: 300 },
  { id: 3, name: 'Quesabirria', cents: 1099 },
  { id: 4, name: 'Tacos', cents: 699 },
]

test('4a. receipt: tax is proportional and shares sum to the exact total', () => {
  const r = splitReceipt({ items: ITEMS, assignments: { 3: 'anthony', 4: 'abdullah', 1: 'juan', 2: 'juan' }, attendees: ['abdullah', 'anthony', 'juan'], payerId: 'juan', taxCents: 300 })
  assert.equal(r.ok, true)
  assert.equal(r.subtotalCents, 2398)
  assert.equal(r.totalCents, 2698)
  assert.equal(Object.values(r.byUser).reduce((a, b) => a + b, 0), r.totalCents)
  // Bigger item subtotal, bigger tax share.
  const taxOf = (u) => r.rows.filter((x) => x.userId === u && x.itemName === 'Tax').reduce((a, b) => a + b.cents, 0)
  assert.ok(taxOf('anthony') > taxOf('abdullah'))
  assert.equal(r.rows.filter((x) => x.itemName === 'Tax').reduce((a, b) => a + b.cents, 0), 300)
})

test('4b. receipt: unassigned items are split only among the people who went', () => {
  const r = splitReceipt({ items: ITEMS, assignments: { 3: 'anthony' }, attendees: ['anthony', 'juan'], payerId: 'juan', taxCents: 0 })
  assert.equal(r.ok, true)
  assert.equal(r.byUser.maaz, undefined) // did not go: no share at all
  const unclaimed = 300 + 300 + 699
  assert.equal(r.byUser.anthony + r.byUser.juan, 1099 + unclaimed)
  assert.equal(r.itemTotals.anthony, 1099) // before tax, assigned items only
  assert.equal(r.itemTotals.juan, 0)
})

test('4c. receipt: leftover cents go to the first person (sorted ids) and everything adds up (many awkward cases)', () => {
  for (const attendees of [['a', 'b', 'c'], ['a', 'b', 'c', 'd', 'e'], ['b', 'c']]) {
    for (const tax of [null, 1, 77, 555]) {
      const r = splitReceipt({ items: [{ id: 1, name: 'x', cents: 1001 }, { id: 2, name: 'y', cents: 333 }, { id: 3, name: 'z', cents: 1 }], assignments: { 1: attendees[0] }, attendees, payerId: 'b', taxCents: tax })
      assert.equal(r.ok, true)
      assert.equal(Object.values(r.byUser).reduce((x, y) => x + y, 0), r.totalCents, `${attendees} tax ${tax}`)
      assert.ok(Object.values(r.byUser).every((c) => Number.isInteger(c) && c >= 0))
    }
  }
  const r = splitReceipt({ items: [{ id: 1, name: 'x', cents: 1000 }], assignments: {}, attendees: ['a', 'b', 'c'], payerId: 'c', taxCents: 0 })
  assert.deepEqual(r.byUser, { a: 334, b: 333, c: 333 }) // the first person in sorted order gets the leftover cent, the same rule as every other split
})

test('4d. receipt: default tax is 8.25 percent, a receipt amount wins, nobody went is refused', () => {
  assert.equal(taxFor(10000, null), 825)
  assert.equal(taxFor(10000, 0), 0)
  assert.equal(taxFor(10000, 555), 555)
  assert.equal(taxFor(1333, null), 110)
  assert.equal(splitReceipt({ items: ITEMS, assignments: {}, attendees: [], payerId: 'a' }).ok, false)
  // Assigned to someone who did not go: treated as unclaimed.
  const r = splitReceipt({ items: [{ id: 1, name: 'x', cents: 900 }], assignments: { 1: 'maaz' }, attendees: ['a', 'b', 'c'], payerId: 'a', taxCents: 0 })
  assert.deepEqual(r.byUser, { a: 300, b: 300, c: 300 })
})

// ---- Insights helpers ----
test('insights: category change vs last month, my share, calendar grid', () => {
  const e = [
    { id: 'a', category: 'groceries', amount_cents: 10000, created_at: '2026-10-10T12:00:00' },
    { id: 'b', category: 'groceries', amount_cents: 11000, created_at: '2026-11-10T12:00:00' },
    { id: 'c', category: 'dining', amount_cents: 5000, created_at: '2026-11-11T12:00:00' },
  ]
  const rows = categoryChanges(e, '2026-11')
  assert.equal(rows.find((r) => r.category === 'groceries').change, 10)
  assert.equal(rows.find((r) => r.category === 'dining').change, null)
  assert.equal(myShareInMonth(e, [{ expense_id: 'b', user_id: ME, share_cents: 2200 }, { expense_id: 'a', user_id: ME, share_cents: 2000 }], ME, '2026-11'), 2200)
  const weeks = calendarWeeks(2026, 12)
  assert.equal(weeks[0][0].iso, '2026-11-29') // December 2026 starts on a Tuesday, so the first week begins Sunday Nov 29
  assert.equal(weeks.flat().filter((c) => c.inMonth).length, 31)
  assert.ok(weeks.every((w) => w.length === 7 || w === weeks[weeks.length - 1]))
})

test('activity day labels: Today, Yesterday, then month and day', () => {
  const now = new Date(2026, 11, 2, 12)
  assert.equal(groupLabel(new Date(2026, 11, 2, 9), now), 'Today')
  assert.equal(groupLabel(new Date(2026, 11, 1, 9), now), 'Yesterday')
  assert.equal(groupLabel(new Date(2026, 10, 30, 9), now), 'Nov 30')
})
