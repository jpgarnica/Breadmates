// What Activity, the summary tiles and Insights all show. One list of rows, one set of totals.
//  - Every expense is a row.
//  - A bill is a row ONLY when all roommates have paid their share. It is dated on the bill's due date and has no payer.
//  - A recorded settlement (a payment between two roommates) is a "Settled" row.
//  - An expense older than 4 days counts as "Settled" (the seed really settles it with payments).
import { billShares } from './bills.js'
import { dayDiff, dayKey } from './dates.js'
import { demoToday } from './demoClock.js'
import { monthKeyOf, previousMonthKey } from './insights.js'

export const SETTLED_AFTER_DAYS = 4

// Bills have no category column, so the category comes from the bill's name.
export function billCategory(name) {
  const n = String(name ?? '').toLowerCase()
  if (/rent|lease/.test(n)) return 'rent'
  if (/internet|wifi|wi-fi|fiber/.test(n)) return 'internet'
  if (/utilit|electric|power|water|gas|trash/.test(n)) return 'utilities'
  return 'other'
}

export const isBillPaidByAll = (bill, memberIds) => memberIds.length > 0 && memberIds.every((id) => (bill.paidIds ?? []).includes(id))

// An expense older than 4 days (whole days, compared with today) is settled.
export const isSettled = (createdAt, today = demoToday()) => dayDiff(createdAt, today) > SETTLED_AFTER_DAYS

// Only the latest bill of each name is "current". Older ones are history (they appear in Activity once fully paid).
export function currentBills(bills) {
  const latest = new Map()
  for (const b of bills) {
    const key = b.name.toLowerCase()
    if (!latest.has(key) || b.due_date > latest.get(key).due_date) latest.set(key, b)
  }
  return bills.filter((b) => latest.get(b.name.toLowerCase()) === b)
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
// The row title is just the bill and "paid". The month (of the bill's DUE DATE) goes under the amount.
export const billRowTitle = (bill) => `${bill.name} paid`
export const billRowMonthLabel = (bill) => `${MONTHS[Number(bill.due_date.slice(5, 7)) - 1]} bill paid`

// When a bill was fully paid: the latest time anyone paid their share. Older data without a time falls back to the due date.
export function billPaidAt(bill) {
  const times = Object.values(bill.paidAt ?? {}).filter(Boolean).sort()
  return times.length ? times[times.length - 1] : bill.due_date
}

// rows: [{ kind: 'expense' | 'bill' | 'settle', id, date, name, cents, category, expense?, bill?, payment? }], newest first.
export function activityRows({ expenses, bills, payments = [], memberIds }) {
  const rows = [
    ...expenses.map((e) => ({ kind: 'expense', id: e.id, date: e.created_at, name: e.description, cents: e.amount_cents, category: e.category, expense: e })),
    ...payments.map((p) => ({ kind: 'settle', id: `pay-${p.id}`, date: p.created_at, name: '', cents: p.amount_cents, category: 'other', payment: p })),
    ...bills
      .filter((b) => isBillPaidByAll(b, memberIds))
      .map((b) => ({ kind: 'bill', id: `bill-${b.id}`, date: billPaidAt(b), name: billRowTitle(b), cents: b.amount_cents, category: billCategory(b.name), bill: b })),
  ]
  const rank = (r) => (r.kind === 'bill' ? 1 : 0)
  return rows.sort((a, b) => dayKey(b.date).localeCompare(dayKey(a.date)) || rank(a) - rank(b) || (rank(a) ? 0 : String(b.date).localeCompare(String(a.date))))
}

// Rows that are money spent (expenses and fully paid bills). Settlements move money between people, they are not spending.
export const spendRows = (rows) => rows.filter((r) => r.kind !== 'settle')

// Is this expense settled for me? Older than 4 days, or the balance with the person it involves is already cleared.
// balances: pair balances from home.js (positive = they owe me).
export function expenseIsSettled({ expense, shares, meId, balances, now = demoToday() }) {
  if (isSettled(expense.created_at, now)) return true
  const mine = shares.filter((s) => s.expense_id === expense.id)
  if (expense.paid_by !== meId) return mine.some((s) => s.user_id === meId) && (balances[expense.paid_by] ?? 0) >= 0
  const debtors = mine.filter((s) => s.user_id !== meId && s.share_cents > 0)
  return debtors.length > 0 && debtors.every((s) => (balances[s.user_id] ?? 0) <= 0)
}

// Settled card text. title = the other person, sub = "You paid" / "Paid you" (or "Paid Rania" between two other roommates).
export function settleView(payment, meId, nameOf) {
  if (payment.from_user === meId) return { who: payment.to_user, title: nameOf(payment.to_user), sub: 'You paid' }
  if (payment.to_user === meId) return { who: payment.from_user, title: nameOf(payment.from_user), sub: 'Paid you' }
  return { who: payment.from_user, title: nameOf(payment.from_user), sub: `Paid ${nameOf(payment.to_user)}` }
}

export const ACTIVITY_FILTERS = ['owe', 'all', 'owed']

// The Owe / All / Owed switch. Only All shows rows between two other roommates and bill cards.
export function filterRows(rows, filter, meId, shares) {
  if (filter === 'all') return rows
  const mineOf = (e) => shares.filter((s) => s.expense_id === e.id && s.user_id === meId).reduce((sum, s) => sum + s.share_cents, 0)
  return rows.filter((r) => {
    if (r.kind === 'bill') return false
    if (r.kind === 'settle') return filter === 'owe' ? r.payment.from_user === meId : r.payment.to_user === meId
    const e = r.expense
    if (filter === 'owe') return e.paid_by !== meId && mineOf(e) > 0
    return e.paid_by === meId && e.amount_cents - mineOf(e) > 0
  })
}

// My share of one row, in cents. An expense: my stored shares. A bill: the stored equal share.
export function rowMyShare(row, shares, userId, memberIds) {
  if (row.kind === 'bill') return billShares(row.cents, memberIds)[userId] ?? 0
  return shares.filter((s) => s.expense_id === row.expense.id && s.user_id === userId).reduce((sum, s) => sum + s.share_cents, 0)
}

// A bill belongs to the month it is due, even when it is paid on another day.
const rowMonth = (row) => (row.kind === 'bill' ? row.bill.due_date.slice(0, 7) : monthKeyOf(row.date))

// Totals for one month from the rows: { total, mine, categories: [{ category, cents, pct, change }] }.
// "change" is the whole-number percent against the month before, or null when that month had nothing in the category.
export function monthSummary(allRows, shares, userId, memberIds, key) {
  const rows = spendRows(allRows)
  const inMonth = (k) => rows.filter((r) => rowMonth(r) === k)
  const sums = (list) => {
    const m = new Map()
    for (const r of list) m.set(r.category, (m.get(r.category) ?? 0) + r.cents)
    return m
  }
  const current = inMonth(key)
  const total = current.reduce((s, r) => s + r.cents, 0)
  const mine = current.reduce((s, r) => s + rowMyShare(r, shares, userId, memberIds), 0)
  const before = sums(inMonth(previousMonthKey(key)))
  const cur = [...sums(current).entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
  // Whole percents that add up to 100 (largest remainder).
  const exact = cur.map(([, c]) => (total ? (c * 100) / total : 0))
  const pcts = exact.map(Math.floor)
  let left = (total ? 100 : 0) - pcts.reduce((a, b) => a + b, 0)
  exact
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
    .forEach(({ i }) => {
      if (left > 0) {
        pcts[i] += 1
        left -= 1
      }
    })
  const categories = cur.map(([category, cents], i) => {
    const prev = before.get(category)
    return { category, cents, pct: pcts[i], change: prev ? Math.round(((cents - prev) * 100) / prev) : null }
  })
  return { total, mine, categories }
}

// The first and last month that have any row, for the Insights arrows.
export function monthRange(rows) {
  const keys = spendRows(rows).map(rowMonth).sort()
  return keys.length ? { first: keys[0], last: keys[keys.length - 1] } : null
}
