// Pure pool helpers. Amounts are integer cents. Contributions are positive, purchases negative.
export const poolBalance = (ledger) => ledger.reduce((sum, row) => sum + row.amount_cents, 0)

export const canSpendFromPool = (ledger, priceCents) => priceCents > 0 && poolBalance(ledger) >= priceCents
