// Logic for the Settle up sheet. `rows` is the list of people I owe, [{ userId, cents }], taken straight from derive().people,
// so each amount is the same pair balance shown on Home.
export const toggleOne = (selected, id) => (selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

export const allSelected = (selected, rows) => rows.length > 0 && rows.every((r) => selected.includes(r.userId))

// Select all: if everyone is already selected, clear; otherwise select every row.
export const toggleAll = (selected, rows) => (allSelected(selected, rows) ? [] : rows.map((r) => r.userId))

// Only rows that still exist count (a row can vanish while the sheet is open, for example after a refresh).
export const selectedRows = (selected, rows) => rows.filter((r) => selected.includes(r.userId))

export const selectedTotal = (selected, rows) => selectedRows(selected, rows).reduce((sum, r) => sum + r.cents, 0)

export const paymentsFor = ({ householdId, meId, selected, rows }) =>
  selectedRows(selected, rows).map((r) => ({ householdId, fromUser: meId, toUser: r.userId, amountCents: r.cents }))

// "Pay Maaz $18.68", "Pay 2 people $42.10", or the empty-state text.
export function payLabel(selected, rows, nameOf, format) {
  const picked = selectedRows(selected, rows)
  if (picked.length === 0) return 'Select who to pay'
  const total = format(selectedTotal(selected, rows))
  return picked.length === 1 ? `Pay ${nameOf(picked[0].userId)} ${total}` : `Pay ${picked.length} people ${total}`
}
