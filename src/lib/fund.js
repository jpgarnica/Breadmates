// Pure emergency fund helpers. Amounts are integer cents.
import { followingDueDate } from './bills.js'

export const fundTotal = (contributions) => contributions.reduce((sum, c) => sum + c.amount_cents, 0)

export function totalsByUser(contributions) {
  const out = {}
  for (const c of contributions) out[c.user_id] = (out[c.user_id] ?? 0) + c.amount_cents
  return out
}

// Whole-number percent toward the goal, between 0 and 100. 0 when no goal is set.
export function progressPercent(totalCents, goalCents) {
  if (!goalCents || goalCents <= 0) return 0
  return Math.max(0, Math.min(100, Math.floor((totalCents * 100) / goalCents)))
}

// After someone contributes, their plan moves to its next period. If the plan was overdue by
// several periods, one contribution catches it up to the next future date.
export function nextDueAfterContribution(nextDue, frequency, today) {
  let next = followingDueDate(nextDue, frequency)
  if (next === null) return nextDue
  let guard = 0
  while (next <= today && guard < 520) {
    next = followingDueDate(next, frequency)
    guard += 1
  }
  return next
}
