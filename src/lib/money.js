// Money helpers. All amounts are integer cents. No floats in money math.

// Split `totalCents` evenly between userIds. Remainder cents go to the first
// people in sorted id order, so the same input always gives the same result.
export function splitEvenly(totalCents, userIds) {
  const ids = [...new Set(userIds)].sort()
  if (!Number.isInteger(totalCents) || totalCents < 0) throw new Error('Amount must be whole cents')
  if (ids.length === 0) throw new Error('Pick at least one person')
  const base = Math.floor(totalCents / ids.length)
  const extra = totalCents - base * ids.length
  return ids.map((userId, i) => ({ userId, cents: base + (i < extra ? 1 : 0) }))
}

// Parse text like "63", "63.5", "$1,234.50" into cents. Returns null if invalid.
export function parseDollarsToCents(text) {
  const clean = String(text ?? '').replace(/[$,\s]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null
  const [whole, frac = ''] = clean.split('.')
  return Number(whole) * 100 + Number((frac + '00').slice(0, 2))
}

export function formatCents(cents) {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(cents)
  const dollars = Math.floor(abs / 100).toLocaleString('en-US')
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`
}
