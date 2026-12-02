// Spending insights. Amounts are integer cents. Months are "YYYY-MM" in the viewer's local time.

export const monthKeyOf = (value) => {
  const d = new Date(value)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function previousMonthKey(key) {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 2, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export const monthTotal = (expenses, key) =>
  expenses.filter((e) => monthKeyOf(e.created_at) === key).reduce((sum, e) => sum + e.amount_cents, 0)

// [{ category, cents, pct }] for one month, biggest first. Percentages are whole numbers that add up to 100.
export function categoryTotals(expenses, key) {
  const byCategory = new Map()
  for (const e of expenses) if (monthKeyOf(e.created_at) === key) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount_cents)
  const total = [...byCategory.values()].reduce((a, b) => a + b, 0)
  const rows = [...byCategory.entries()]
    .map(([category, cents]) => ({ category, cents, exact: total ? (cents * 100) / total : 0 }))
    .sort((a, b) => b.cents - a.cents || (a.category < b.category ? -1 : 1))
  // Largest remainder method, so the shown percents add up to exactly 100.
  const pcts = rows.map((r) => Math.floor(r.exact))
  let left = (total ? 100 : 0) - pcts.reduce((a, b) => a + b, 0)
  rows
    .map((r, i) => ({ i, frac: r.exact - Math.floor(r.exact) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
    .forEach(({ i }) => {
      if (left > 0) {
        pcts[i] += 1
        left -= 1
      }
    })
  return rows.map((r, i) => ({ category: r.category, cents: r.cents, pct: pcts[i] }))
}

// "12% more than last month". Returns null when there is nothing to compare with.
export function changeVsLast(currentCents, previousCents) {
  if (!previousCents || previousCents <= 0) return null
  const pct = Math.round(((currentCents - previousCents) * 100) / previousCents)
  if (pct === 0) return { pct: 0, direction: 'same', text: 'Same as last month' }
  const direction = pct > 0 ? 'more' : 'less'
  return { pct: Math.abs(pct), direction, text: `${Math.abs(pct)}% ${direction} than last month` }
}

// Arc lengths for a donut drawn with stroke-dasharray. Each slice gets its own dash and offset.
export function donutSlices(items, circumference, gap = 0) {
  const total = items.reduce((sum, i) => sum + i.cents, 0)
  let offset = 0
  return items.map((item) => {
    const full = total ? (item.cents / total) * circumference : 0
    const dash = Math.max(0, full - (items.length > 1 ? gap : 0))
    const slice = { ...item, dash, rest: circumference - dash, offset: offset === 0 ? 0 : -offset }
    offset += full
    return slice
  })
}
