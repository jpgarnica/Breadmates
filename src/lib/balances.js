// Pure balance logic. All amounts are integer cents.
// Positive net balance = the household owes this person. Negative = this person owes the household.

// expenses: [{ id, paid_by, amount_cents }]
// shares: [{ expense_id, user_id, share_cents }]
// payments: [{ from_user, to_user, amount_cents }]  (simulated settle-ups)
export function computeBalances({ memberIds, expenses, shares, payments }) {
  const net = {}
  for (const id of memberIds) net[id] = 0
  const add = (id, cents) => {
    net[id] = (net[id] ?? 0) + cents
  }
  for (const e of expenses) add(e.paid_by, e.amount_cents)
  for (const s of shares) add(s.user_id, -s.share_cents)
  for (const p of payments) {
    add(p.from_user, p.amount_cents)
    add(p.to_user, -p.amount_cents)
  }
  return net
}

// Turn net balances into a short list of "A pays B" transfers.
// Greedy: the biggest debtor pays the biggest creditor. This never needs more than
// (people - 1) transfers. Finding the true minimum is a hard problem, so this is a
// standard close approximation.
export function settleUp(net) {
  const byAmountThenId = (a, b) => b.cents - a.cents || (a.id < b.id ? -1 : 1)
  const creditors = []
  const debtors = []
  for (const [id, cents] of Object.entries(net)) {
    if (cents > 0) creditors.push({ id, cents })
    else if (cents < 0) debtors.push({ id, cents: -cents })
  }
  creditors.sort(byAmountThenId)
  debtors.sort(byAmountThenId)

  const transfers = []
  let c = 0
  let d = 0
  while (c < creditors.length && d < debtors.length) {
    const amount = Math.min(creditors[c].cents, debtors[d].cents)
    transfers.push({ from: debtors[d].id, to: creditors[c].id, cents: amount })
    creditors[c].cents -= amount
    debtors[d].cents -= amount
    if (creditors[c].cents === 0) c++
    if (debtors[d].cents === 0) d++
  }
  return transfers
}

// Split a person's position into who they owe and who owes them, from the transfer list.
export function positionFor(userId, transfers) {
  return {
    iOwe: transfers.filter((t) => t.from === userId),
    owedToMe: transfers.filter((t) => t.to === userId),
  }
}
