// Dispute rules. Pure and testable. Amounts are integer cents.
import { formatCents, splitEvenly } from './money.js'

export const DISPUTE_REASONS = [
  { key: 'not_mine', label: 'Not my purchase' },
  { key: 'wrong_amount', label: 'Wrong amount' },
  { key: 'share_off', label: 'My share looks off' },
  { key: 'already_paid', label: 'I already paid my share' },
]
export const reasonLabel = (key) => DISPUTE_REASONS.find((r) => r.key === key)?.label ?? key

// "$21.00 each" or "$21.01 or $21.00 each" when the cents do not divide evenly.
export function eachText(totalCents, ids) {
  const cents = splitEvenly(totalCents, ids).map((s) => s.cents)
  const hi = Math.max(...cents)
  const lo = Math.min(...cents)
  return hi === lo ? `${formatCents(hi)} each` : `${formatCents(hi)} or ${formatCents(lo)} each`
}

// expense: { amount_cents, paid_by }, shares: [{ user_id, share_cents }] (this expense only).
// Returns one short plain sentence. No AI. Also the facts the AI is asked to rephrase.
export function ruleDisputeSuggestion({ reason, expense, shares, userId, nameOf }) {
  const total = expense.amount_cents
  const people = [...new Set(shares.map((s) => s.user_id))]
  const mine = shares.filter((s) => s.user_id === userId).reduce((sum, s) => sum + s.share_cents, 0)
  const others = people.filter((id) => id !== userId)
  const payer = nameOf(expense.paid_by)

  if (reason === 'not_mine') {
    if (!people.includes(userId)) return `You are not on this expense, so there is nothing to remove. If it still looks wrong, ask ${payer} who it was for.`
    if (expense.paid_by === userId) return `You paid this one, so you cannot be removed from it. Edit who shares it, or ask the others to confirm they got it.`
    if (others.length === 0) return `You are the only person on this expense. Ask ${payer} to delete it or pick the right people.`
    return `Suggested: remove you from this expense and split ${formatCents(total)} between the other ${others.length}: ${eachText(total, others)}.`
  }
  if (reason === 'wrong_amount') {
    return `Suggested: ask ${payer}, who paid, to check the receipt. If ${formatCents(total)} is wrong, fix the total and everyone's share will split again.`
  }
  if (reason === 'share_off') {
    if (people.length === 0) return 'Nobody is on this expense yet. Ask the payer to pick who shares it.'
    const even = splitEvenly(total, people).map((s) => s.cents)
    const evenLo = Math.min(...even)
    const evenHi = Math.max(...even)
    if (!people.includes(userId)) return `You are not on this expense. If you should be, ask ${payer} to add you.`
    if (mine >= evenLo && mine <= evenHi) return `Your share of ${formatCents(mine)} matches an even split between ${people.length} people (${eachText(total, people)}). Check whether everyone should share equally.`
    return `Suggested: an even split between ${people.length} people is ${eachText(total, people)}. Your share is ${formatCents(mine)}, so ask ${payer} to adjust it if the split should be equal.`
  }
  // already_paid
  if (expense.paid_by === userId) return `You paid this expense, so others owe you. If someone already paid you back, record it with Settle on Home.`
  return `Suggested: you owe ${payer} ${formatCents(mine)} for this one. If you already paid ${payer}, tap Settle on Home to record it so your balance updates.`
}
