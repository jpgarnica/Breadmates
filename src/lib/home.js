// The numbers on Home. Pure functions, integer cents. They use the same expenses, shares, payments and bills
// that the Activity and Bills views use, so the screens always agree.
import { billShares } from './bills.js'
import { dayDiff } from './dates.js'

// Pair balances from my point of view. Positive = that person owes me. Negative = I owe them.
// - Someone else paid and I share it: I owe my share to the payer.
// - I paid and others share it: each owes me their share.
// - A recorded payment moves the balance toward zero.
export function pairBalances({ meId, expenses, shares, payments = [] }) {
  const bal = {}
  const add = (id, cents) => {
    if (id !== meId) bal[id] = (bal[id] ?? 0) + cents
  }
  const byExpense = new Map()
  for (const s of shares) {
    if (!byExpense.has(s.expense_id)) byExpense.set(s.expense_id, [])
    byExpense.get(s.expense_id).push(s)
  }
  for (const e of expenses) {
    for (const s of byExpense.get(e.id) ?? []) {
      if (e.paid_by === meId && s.user_id !== meId) add(s.user_id, s.share_cents)
      else if (e.paid_by !== meId && s.user_id === meId) add(e.paid_by, -s.share_cents)
    }
  }
  for (const p of payments) {
    if (p.from_user === meId) add(p.to_user, p.amount_cents) // I paid them: I owe them less
    else if (p.to_user === meId) add(p.from_user, -p.amount_cents) // they paid me: they owe me less
  }
  return bal
}

// Bills I have not paid whose due date has passed. Upcoming and paid bills never count.
export function overdueBills({ bills, meId, today }) {
  return bills
    .filter((b) => !(b.paidIds ?? []).includes(meId) && dayDiff(b.due_date, today) > 0)
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
}

// { owe, owed, overdue, total } where total = owe - owed (the hero number). `overdue` only feeds the red bill card.
// All cents, all >= 0 except total.
export function homeNumbers({ meId, memberIds, expenses, shares, payments, bills, today }) {
  const bal = pairBalances({ meId, expenses, shares, payments })
  let owe = 0
  let owed = 0
  const iOwe = []
  for (const [id, cents] of Object.entries(bal)) {
    if (cents < 0) {
      owe += -cents
      iOwe.push({ userId: id, cents: -cents })
    } else if (cents > 0) owed += cents
  }
  iOwe.sort((a, b) => b.cents - a.cents || (a.userId < b.userId ? -1 : 1))
  const late = overdueBills({ bills, meId, today })
  const overdue = late.reduce((sum, b) => sum + (billShares(b.amount_cents, memberIds)[meId] ?? 0), 0)
  return { owe, owed, overdue, total: owe - owed, iOwe, overdueBills: late, balances: bal }
}

// What the big number says: { label, cents, state: 'owe' | 'owed' | 'settled' }
export function headline(total) {
  if (total > 0) return { label: 'You owe', cents: total, state: 'owe' }
  if (total < 0) return { label: "You're owed", cents: -total, state: 'owed' }
  return { label: 'All settled', cents: 0, state: 'settled' }
}
