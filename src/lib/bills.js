import { demoToday } from './demoClock.js'

// Pure bill and date helpers. Dates are plain "YYYY-MM-DD" strings, handled in UTC so time zones cannot shift them.

const pad = (n) => String(n).padStart(2, '0')

export function todayISO(now = demoToday()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function isValidISODate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(text))) return false
  const d = new Date(`${text}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text
}

export function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// Adds whole months, keeping the day when it exists and clamping to the last day when it does not (Jan 31 + 1 = Feb 28).
export function addMonths(iso, months) {
  const [y, m, day] = iso.split('-').map(Number)
  const total = y * 12 + (m - 1) + months
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate()
  return `${ny}-${pad(nm)}-${pad(Math.min(day, lastDay))}`
}

export function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86400000)
}

// The date after `dueDate` for a recurring bill, or null for a one-time bill.
export function followingDueDate(dueDate, recurrence) {
  if (recurrence === 'weekly') return addDays(dueDate, 7)
  if (recurrence === 'monthly') return addMonths(dueDate, 1)
  return null
}

// { state: 'overdue' | 'due-soon' | 'upcoming', daysUntil, label }
export function billStatus(dueDate, today, soonDays = 3) {
  const daysUntil = daysBetween(today, dueDate)
  if (daysUntil < 0) {
    const n = -daysUntil
    return { state: 'overdue', daysUntil, label: `Overdue by ${n} day${n === 1 ? '' : 's'}` }
  }
  if (daysUntil === 0) return { state: 'due-soon', daysUntil, label: 'Due today' }
  if (daysUntil <= soonDays) return { state: 'due-soon', daysUntil, label: `Due in ${daysUntil} day${daysUntil === 1 ? '' : 's'}` }
  return { state: 'upcoming', daysUntil, label: `Due in ${daysUntil} days` }
}

export const needsAttention = (dueDate, today) => billStatus(dueDate, today).state !== 'upcoming'

// Each roommate's equal share of a bill, in cents. The shares always add up to the bill. Everyone sorted by id so the extra cent is stable.
export function billShares(amountCents, memberIds) {
  const ids = [...memberIds].sort()
  const base = Math.floor(amountCents / ids.length)
  const extra = amountCents - base * ids.length
  return Object.fromEntries(ids.map((id, i) => [id, base + (i < extra ? 1 : 0)]))
}

// { paid: 3, total: 5, text: '3 of 5 paid', paidIds: Set } counting only current roommates.
export function paidSummary(paidIds, memberIds) {
  const set = new Set(memberIds.filter((id) => (paidIds ?? []).includes(id)))
  return { paid: set.size, total: memberIds.length, text: `${set.size} of ${memberIds.length} paid`, paidIds: set }
}
