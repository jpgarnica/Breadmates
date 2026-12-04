// Pure receipt logic. All amounts are integer cents.
import { splitEvenly } from './money.js'

// The built-in sample (Scan receipt without a photo). Tax is the 8.25 percent rule: 3397 * 0.0825 = 280 cents.
export const SAMPLE_RECEIPT = {
  merchant: 'Salsa Verde Tacos',
  items: [
    { name: 'Coca-Cola', cents: 300 },
    { name: 'Lemonade', cents: 300 },
    { name: 'Horchata', cents: 300 },
    { name: 'Quesabirria', cents: 1099 },
    { name: 'Tacos Al Pastor x3', cents: 699 },
    { name: 'Tacos Asada x3', cents: 699 },
  ],
  taxCents: 280,
  tipCents: 0,
  totalCents: 3677,
}

export const sumItems = (items) => items.reduce((sum, it) => sum + it.cents, 0)

// Checks that items + tax + tip equals the printed total.
export function validateReceipt({ items, taxCents, tipCents, totalCents }) {
  const expected = sumItems(items) + taxCents + tipCents
  const diffCents = totalCents - expected
  return { ok: diffCents === 0, diffCents, expectedCents: expected }
}

// Split `extraCents` between people in proportion to `weights` ({ id: cents }).
// Largest remainder method, ties broken by id, so the result always adds up exactly.
export function allocateProportionally(extraCents, weights) {
  const ids = Object.keys(weights).sort()
  const totalWeight = ids.reduce((sum, id) => sum + weights[id], 0)
  if (totalWeight <= 0) throw new Error('Nothing is assigned yet.')
  const out = {}
  const remainders = []
  let given = 0
  for (const id of ids) {
    const product = extraCents * weights[id]
    out[id] = Math.floor(product / totalWeight)
    remainders.push({ id, rem: product % totalWeight })
    given += out[id]
  }
  remainders.sort((a, b) => b.rem - a.rem || (a.id < b.id ? -1 : 1))
  for (let i = 0; i < extraCents - given; i++) out[remainders[i].id] += 1
  return out
}

// items: [{ id, name, cents }], assignments: { itemId: [userId, ...] }
// Returns { ok, error, byUser: { userId: totalCents }, rows: [{ userId, cents, itemName }] }
// rows are ready to save as expense_shares and add up to items + tax + tip.
export function computeReceiptShares({ items, assignments, taxCents, tipCents }) {
  const rows = []
  const itemTotals = {}
  for (const item of items) {
    const people = assignments[item.id] ?? []
    if (people.length === 0) return { ok: false, error: `Assign "${item.name}" to at least one person.`, byUser: {}, rows: [] }
    for (const s of splitEvenly(item.cents, people)) {
      if (s.cents > 0) rows.push({ userId: s.userId, cents: s.cents, itemName: item.name })
      itemTotals[s.userId] = (itemTotals[s.userId] ?? 0) + s.cents
    }
  }
  const extra = taxCents + tipCents
  const byUser = { ...itemTotals }
  if (extra > 0) {
    if (Object.values(itemTotals).every((v) => v === 0)) {
      return { ok: false, error: 'Nothing is assigned yet.', byUser: {}, rows: [] }
    }
    const extras = allocateProportionally(extra, itemTotals)
    for (const [userId, cents] of Object.entries(extras)) {
      if (cents > 0) rows.push({ userId, cents, itemName: 'Tax & tip' })
      byUser[userId] += cents
    }
  }
  return { ok: true, error: '', byUser, rows }
}
