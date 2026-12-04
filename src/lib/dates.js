// Friendly dates for people to read. Never shows a raw ISO date.
// Accepts "2026-12-03" (a plain date) or a full timestamp. Everything is judged in the viewer's local day.

import { demoToday } from './demoClock.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// Midnight (local) of the day the value falls on.
export function startOfDay(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  const d = new Date(value)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

// Whole days from `from` to `to` (positive when `to` is later).
export const dayDiff = (from, to) => Math.round((startOfDay(to) - startOfDay(from)) / 86400000)

// A stable key for grouping by day: "2026-12-03".
export function dayKey(value) {
  const d = startOfDay(value)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Today, Yesterday, a weekday name within the past week, otherwise "Dec 3" (with the year if it is not this year).
// Dates in the near future read "Tomorrow", then "Dec 4".
export function friendlyDate(value, now = demoToday()) {
  const diff = dayDiff(now, value)
  if (diff === 0) return 'Today'
  if (diff === -1) return 'Yesterday'
  if (diff === 1) return 'Tomorrow'
  const d = startOfDay(value)
  if (diff < -1 && diff >= -6) return WEEKDAYS[d.getDay()]
  const base = `${MONTHS[d.getMonth()]} ${d.getDate()}`
  return d.getFullYear() === startOfDay(now).getFullYear() ? base : `${base}, ${d.getFullYear()}`
}

// "3 days left", "Due today", "2 days overdue" for a due date.
export function dueText(dueDate, now = demoToday()) {
  const diff = dayDiff(now, dueDate)
  if (diff === 0) return 'Due today'
  if (diff === 1) return '1 day left'
  if (diff > 1) return `${diff} days left`
  return diff === -1 ? '1 day overdue' : `${-diff} days overdue`
}

// Day headings on Activity: Today, Yesterday, then "Nov 30" (with the year if it is not this year).
export function groupLabel(value, now = demoToday()) {
  const diff = dayDiff(now, value)
  if (diff === 0) return 'Today'
  if (diff === -1) return 'Yesterday'
  const d = startOfDay(value)
  const base = `${MONTHS[d.getMonth()]} ${d.getDate()}`
  return d.getFullYear() === startOfDay(now).getFullYear() ? base : `${base}, ${d.getFullYear()}`
}

// "Nov 29" for a date, always month and day.
export function friendlyMonthDay(value) {
  const d = startOfDay(value)
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`
}
