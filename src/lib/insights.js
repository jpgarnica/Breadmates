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

export function nextMonthKey(key) {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export const monthName = (key) => {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long' })
}

// Category rows for one month with the whole-number change against the month before (null when there was nothing to compare).
export function categoryChanges(expenses, key) {
  const before = new Map(categoryTotals(expenses, previousMonthKey(key)).map((r) => [r.category, r.cents]))
  return categoryTotals(expenses, key).map((r) => {
    const prev = before.get(r.category)
    return { ...r, change: prev ? Math.round(((r.cents - prev) * 100) / prev) : null }
  })
}

// What I owe for expenses in a month: my own shares of every expense that month, in cents.
export function myShareInMonth(expenses, shares, userId, key) {
  const ids = new Set(expenses.filter((e) => monthKeyOf(e.created_at) === key).map((e) => e.id))
  return shares.filter((s) => ids.has(s.expense_id) && s.user_id === userId).reduce((sum, s) => sum + s.share_cents, 0)
}

// Weeks (Sunday first) covering one month. Leading days from the month before fill the first week.
// Each cell: { iso: 'YYYY-MM-DD', day, inMonth }.
export function calendarWeeks(year, month) {
  const pad = (n) => String(n).padStart(2, '0')
  const first = new Date(year, month - 1, 1)
  const daysInMonth = new Date(year, month, 0).getDate()
  const cells = []
  for (let i = first.getDay(); i > 0; i--) {
    const d = new Date(year, month - 1, 1 - i)
    cells.push({ iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, day: d.getDate(), inMonth: false })
  }
  for (let day = 1; day <= daysInMonth; day++) cells.push({ iso: `${year}-${pad(month)}-${pad(day)}`, day, inMonth: true })
  const weeks = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

// 'paid' | 'overdue' | 'upcoming' for me. Paid wins, then overdue (due before today).
export function billState({ bill, userId, today }) {
  if ((bill.paidIds ?? []).includes(userId)) return 'paid'
  return bill.due_date < today ? 'overdue' : 'upcoming'
}

// Which month the bill calendar shows: the month of the latest due date among the bills (so upcoming dues such as
// Dec 4 and Dec 9 are visible), but never a month before today's month. Returns { year, month } with month 1 to 12.
export function calendarMonthFor(bills, today) {
  const t = new Date(today)
  let year = t.getFullYear()
  let month = t.getMonth() + 1
  for (const b of bills) {
    const y = Number(b.due_date.slice(0, 4))
    const m = Number(b.due_date.slice(5, 7))
    if (y > year || (y === year && m > month)) {
      year = y
      month = m
    }
  }
  return { year, month }
}
