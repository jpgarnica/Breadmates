import test from 'node:test'
import assert from 'node:assert/strict'
import { fundTotal, nextDueAfterContribution, progressPercent, totalsByUser } from '../src/lib/fund.js'

const rows = [
  { user_id: 'a', amount_cents: 2500 },
  { user_id: 'b', amount_cents: 1000 },
  { user_id: 'a', amount_cents: 500 },
]

test('totals overall and per person', () => {
  assert.equal(fundTotal(rows), 4000)
  assert.equal(fundTotal([]), 0)
  assert.deepEqual(totalsByUser(rows), { a: 3000, b: 1000 })
})

test('progress is clamped between 0 and 100 and handles no goal', () => {
  assert.equal(progressPercent(4000, 100000), 4)
  assert.equal(progressPercent(100000, 100000), 100)
  assert.equal(progressPercent(250000, 100000), 100)
  assert.equal(progressPercent(500, 0), 0)
  assert.equal(progressPercent(0, 100000), 0)
})

test('contributing moves a plan to its next period', () => {
  assert.equal(nextDueAfterContribution('2026-12-05', 'monthly', '2026-12-01'), '2027-01-05')
  assert.equal(nextDueAfterContribution('2026-12-05', 'weekly', '2026-12-01'), '2026-12-12')
})

test('an overdue plan catches up to a future date after one contribution', () => {
  assert.equal(nextDueAfterContribution('2026-10-01', 'monthly', '2026-12-01'), '2027-01-01')
  assert.equal(nextDueAfterContribution('2026-11-01', 'weekly', '2026-12-01'), '2026-12-06')
  // due today and contributed today means the next period, never today again
  assert.equal(nextDueAfterContribution('2026-12-01', 'weekly', '2026-12-01'), '2026-12-08')
})
