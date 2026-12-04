// Receipt splitting for the drag-and-drop screen. All amounts are integer cents.
//  - Each item is given to one person, or left unclaimed.
//  - Unclaimed items are split evenly between the people who went.
//  - Tax (8.25% when taxCents is null, otherwise the amount from the receipt, even 0) is split in proportion to each person's item subtotal.
//  - Leftover rounding cents go to the first person in sorted id order (the same rule as every other split), so the shares always add up to the exact total.
import { allocateProportionally } from './receipt.js'

export const DEFAULT_TAX_RATE_BP = 825 // 8.25% in basis points

export const taxFor = (subtotalCents, givenTaxCents) =>
  Number.isInteger(givenTaxCents) && givenTaxCents >= 0 ? givenTaxCents : Math.round((subtotalCents * DEFAULT_TAX_RATE_BP) / 10000)

// items: [{ id, name, cents }]; assignments: { itemId: userId }; attendees: [userId] (people who went);
// payerId: who paid; taxCents: amount from the receipt or null.
// Returns { ok, error?, subtotalCents, taxCents, totalCents, byUser: { userId: cents }, itemTotals: { userId: cents before tax },
//           rows: [{ userId, cents, itemName }] }  (rows are ready to save as expense_shares)
export function splitReceipt({ items, assignments, attendees, payerId, taxCents = null }) {
  const went = [...new Set(attendees)].sort()
  if (went.length === 0) return { ok: false, error: 'Pick at least one person who went.' }
  const subtotalCents = items.reduce((s, it) => s + it.cents, 0)
  const tax = taxFor(subtotalCents, taxCents)

  const rows = []
  const itemTotals = Object.fromEntries(went.map((id) => [id, 0]))
  let unclaimed = 0
  for (const it of items) {
    const who = assignments[it.id]
    if (who && went.includes(who)) {
      rows.push({ userId: who, cents: it.cents, itemName: it.name })
      itemTotals[who] += it.cents
    } else unclaimed += it.cents
  }

  // Unclaimed items: an even floor share each. The leftover cents go to the first person (sorted ids) below.
  const evenShare = Math.floor(unclaimed / went.length)
  const leftoverUnclaimed = unclaimed - evenShare * went.length
  const subtotalByUser = {}
  for (const id of went) {
    subtotalByUser[id] = itemTotals[id] + evenShare
    if (evenShare > 0) rows.push({ userId: id, cents: evenShare, itemName: 'Shared items' })
  }

  // Tax in proportion to each person's subtotal (before the leftover cents). Leftover tax cents also go to the first person.
  const weightTotal = went.reduce((s, id) => s + subtotalByUser[id], 0)
  let taxByUser = {}
  let leftoverTax = 0
  if (weightTotal > 0 && tax > 0) {
    const weights = Object.fromEntries(went.map((id) => [id, subtotalByUser[id]]))
    taxByUser = allocateProportionally(tax, weights)
  } else leftoverTax = tax
  for (const id of went) if (taxByUser[id] > 0) rows.push({ userId: id, cents: taxByUser[id], itemName: 'Tax' })

  const leftover = leftoverUnclaimed + leftoverTax
  if (leftover > 0) rows.push({ userId: went[0], cents: leftover, itemName: leftoverUnclaimed ? 'Rounding' : 'Tax' })

  const totalCents = subtotalCents + tax
  const byUser = {}
  for (const r of rows) byUser[r.userId] = (byUser[r.userId] ?? 0) + r.cents
  const sum = Object.values(byUser).reduce((a, b) => a + b, 0)
  if (sum !== totalCents) return { ok: false, error: 'The shares do not add up to the total.' }
  return { ok: true, subtotalCents, taxCents: tax, totalCents, byUser, itemTotals, rows }
}
