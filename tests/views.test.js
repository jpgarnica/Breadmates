import test from 'node:test'
import assert from 'node:assert/strict'
import { dayDiff, dayKey, dueText, friendlyDate, startOfDay } from '../src/lib/dates.js'
import { myPositionOnExpense, sharesByPerson } from '../src/lib/expenseView.js'
import { categoryTotals, changeVsLast, donutSlices, monthKeyOf, monthTotal, previousMonthKey } from '../src/lib/insights.js'

const NOW = new Date(2026, 11, 3, 15, 0) // Thursday Dec 3 2026, local time

test('friendly dates: today, yesterday, weekday names, then month and day', () => {
  assert.equal(friendlyDate(new Date(2026, 11, 3, 8, 0), NOW), 'Today')
  assert.equal(friendlyDate('2026-12-03', NOW), 'Today')
  assert.equal(friendlyDate(new Date(2026, 11, 2, 23, 59), NOW), 'Yesterday')
  assert.equal(friendlyDate('2026-12-01', NOW), 'Tuesday')
  assert.equal(friendlyDate('2026-11-27', NOW), 'Friday') // 6 days ago is still a weekday name
  assert.equal(friendlyDate('2026-11-26', NOW), 'Nov 26') // 7 days ago is not
  assert.equal(friendlyDate('2026-12-04', NOW), 'Tomorrow')
  assert.equal(friendlyDate('2026-12-20', NOW), 'Dec 20')
  assert.equal(friendlyDate('2025-12-20', NOW), 'Dec 20, 2025')
})

test('friendly dates never show a raw ISO date', () => {
  for (const v of ['2026-12-03', '2026-11-01', '2026-12-25', new Date(2026, 0, 5).toISOString()]) assert.ok(!/\d{4}-\d{2}-\d{2}/.test(friendlyDate(v, NOW)), v)
})

test('days left and overdue wording', () => {
  assert.equal(dueText('2026-12-06', NOW), '3 days left')
  assert.equal(dueText('2026-12-04', NOW), '1 day left')
  assert.equal(dueText('2026-12-03', NOW), 'Due today')
  assert.equal(dueText('2026-12-02', NOW), '1 day overdue')
  assert.equal(dueText('2026-11-30', NOW), '3 days overdue')
})

test('day helpers use the local day', () => {
  assert.equal(dayKey(new Date(2026, 11, 3, 23, 59)), '2026-12-03')
  assert.equal(dayDiff('2026-12-01', '2026-12-03'), 2)
  assert.equal(startOfDay('2026-12-03').getDate(), 3)
})

const expense = { id: 'e1', paid_by: 'rania', amount_cents: 10000 }
const shares = [
  { expense_id: 'e1', user_id: 'rania', share_cents: 3334 },
  { expense_id: 'e1', user_id: 'juan', share_cents: 3333 },
  { expense_id: 'e1', user_id: 'maaz', share_cents: 3333 },
  { expense_id: 'other', user_id: 'juan', share_cents: 999 },
]

test('what I owe on an expense someone else paid', () => {
  assert.deepEqual(myPositionOnExpense(expense, shares, 'juan'), { kind: 'owe', cents: 3333 })
})

test('what I am owed on an expense I paid (everyone else’s shares)', () => {
  assert.deepEqual(myPositionOnExpense(expense, shares, 'rania'), { kind: 'owed', cents: 6666 })
})

test('no position when I am not part of the expense', () => {
  assert.deepEqual(myPositionOnExpense(expense, shares, 'anthony'), { kind: 'none', cents: 0 })
  // I paid it all for myself: nothing owed
  assert.deepEqual(myPositionOnExpense({ id: 'e2', paid_by: 'juan', amount_cents: 500 }, [{ expense_id: 'e2', user_id: 'juan', share_cents: 500 }], 'juan'), { kind: 'none', cents: 0 })
})

test('receipt items add up per person', () => {
  const items = [
    { expense_id: 'r', user_id: 'a', share_cents: 500 },
    { expense_id: 'r', user_id: 'a', share_cents: 120 },
    { expense_id: 'r', user_id: 'b', share_cents: 300 },
  ]
  assert.deepEqual(sharesByPerson('r', items), [{ userId: 'a', cents: 620 }, { userId: 'b', cents: 300 }])
})

const mk = (iso, category, cents) => ({ created_at: iso, category, amount_cents: cents })
const rows = [
  mk(new Date(2026, 11, 1, 9).toISOString(), 'rent', 300000),
  mk(new Date(2026, 11, 2, 9).toISOString(), 'groceries', 10000),
  mk(new Date(2026, 11, 2, 10).toISOString(), 'groceries', 5000),
  mk(new Date(2026, 10, 5, 9).toISOString(), 'rent', 250000),
  mk(new Date(2026, 10, 9, 9).toISOString(), 'dining', 5000),
]

test('month keys and totals', () => {
  assert.equal(monthKeyOf(new Date(2026, 11, 1, 9)), '2026-12')
  assert.equal(previousMonthKey('2026-12'), '2026-11')
  assert.equal(previousMonthKey('2026-01'), '2025-12')
  assert.equal(monthTotal(rows, '2026-12'), 315000)
  assert.equal(monthTotal(rows, '2026-11'), 255000)
  assert.equal(monthTotal(rows, '2026-10'), 0)
})

test('category totals are sorted and the percents add up to exactly 100', () => {
  const t = categoryTotals(rows, '2026-12')
  assert.deepEqual(t.map((r) => r.category), ['rent', 'groceries'])
  assert.equal(t.reduce((s, r) => s + r.pct, 0), 100)
  const odd = categoryTotals([mk(new Date(2026, 11, 1, 9).toISOString(), 'a', 100), mk(new Date(2026, 11, 1, 9).toISOString(), 'b', 100), mk(new Date(2026, 11, 1, 9).toISOString(), 'c', 100)], '2026-12')
  assert.equal(odd.reduce((s, r) => s + r.pct, 0), 100) // 33 + 33 + 34
  assert.deepEqual(categoryTotals(rows, '2026-10'), [])
})

test('vs last month: more, less, same, and no last month', () => {
  assert.deepEqual(changeVsLast(112000, 100000), { pct: 12, direction: 'more', text: '12% more than last month' })
  assert.equal(changeVsLast(88000, 100000).text, '12% less than last month')
  assert.equal(changeVsLast(100000, 100000).text, 'Same as last month')
  assert.equal(changeVsLast(5000, 0), null)
  assert.equal(changeVsLast(0, 0), null)
})

test('donut slices add up to the whole circle', () => {
  const items = [{ category: 'a', cents: 50 }, { category: 'b', cents: 30 }, { category: 'c', cents: 20 }]
  const slices = donutSlices(items, 100, 2)
  assert.equal(slices[0].offset, 0)
  assert.ok(Math.abs(slices[1].offset + 50) < 1e-9)
  assert.ok(Math.abs(slices.reduce((s, x) => s + x.dash + 2, 0) - 100) < 1e-9)
  assert.deepEqual(donutSlices([], 100), [])
  assert.equal(donutSlices([{ category: 'a', cents: 10 }], 100, 2)[0].dash, 100) // a single slice has no gap
})
