// What one expense means for one person. Amounts are integer cents.

// shares: [{ expense_id, user_id, share_cents }]. Returns { kind: 'owe' | 'owed' | 'none', cents }.
// - If someone else paid and I share it, I owe my share.
// - If I paid, I am owed everyone else's shares (the total minus my own share).
export function myPositionOnExpense(expense, shares, userId) {
  const mine = shares.filter((s) => s.expense_id === expense.id && s.user_id === userId).reduce((sum, s) => sum + s.share_cents, 0)
  if (expense.paid_by === userId) {
    const owed = expense.amount_cents - mine
    return owed > 0 ? { kind: 'owed', cents: owed } : { kind: 'none', cents: 0 }
  }
  return mine > 0 ? { kind: 'owe', cents: mine } : { kind: 'none', cents: 0 }
}

// Each person's total share of one expense (receipt items add up per person), biggest first.
export function sharesByPerson(expenseId, shares) {
  const totals = new Map()
  for (const s of shares) if (s.expense_id === expenseId) totals.set(s.user_id, (totals.get(s.user_id) ?? 0) + s.share_cents)
  return [...totals.entries()].map(([userId, cents]) => ({ userId, cents })).sort((a, b) => b.cents - a.cents || (a.userId < b.userId ? -1 : 1))
}
