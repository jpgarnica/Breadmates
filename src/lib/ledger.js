// The household's raw data, and the pure functions that change it. The shared store (store.js) uses these for the
// instant on-screen update, and the tests use the same ones, so what you see is always the same math.
// data = { expenses, shares, payments, disputes, bills, shopping }. Nothing here stores a total: totals are derived.
import { activityRows, monthSummary, spendRows } from './activity.js'
import { billShares } from './bills.js'
import { headline, homeNumbers } from './home.js'
import { monthKeyOf } from './insights.js'

export const emptyData = () => ({ expenses: [], shares: [], payments: [], disputes: [], bills: [], shopping: [] })

export const withExpense = (d, expense, shareRows) => ({ ...d, expenses: [expense, ...d.expenses.filter((e) => e.id !== expense.id)], shares: [...d.shares.filter((s) => s.expense_id !== expense.id), ...shareRows] })
export const withoutExpense = (d, id) => ({ ...d, expenses: d.expenses.filter((e) => e.id !== id), shares: d.shares.filter((s) => s.expense_id !== id) })
export const withPayments = (d, rows) => ({ ...d, payments: [...rows, ...d.payments] })
export const withBillPaid = (d, billId, userId, paidAt) => ({
  ...d,
  bills: d.bills.map((b) => (b.id !== billId ? b : { ...b, paidIds: b.paidIds.includes(userId) ? b.paidIds : [...b.paidIds, userId], paidAt: { ...(b.paidAt ?? {}), [userId]: paidAt } })),
})
export const withBill = (d, bill) => ({ ...d, bills: [...d.bills, { paidIds: [], paidAt: {}, ...bill }] })
export const withoutBill = (d, id) => ({ ...d, bills: d.bills.filter((b) => b.id !== id) })
export const withShoppingItem = (d, item) => ({ ...d, shopping: [...d.shopping, item] })
export const withoutShoppingItem = (d, id) => ({ ...d, shopping: d.shopping.filter((i) => i.id !== id) })
export const withItemBought = (d, id, patch) => ({ ...d, shopping: d.shopping.map((i) => (i.id === id ? { ...i, ...patch, bought: true } : i)) })

// Everything the screens show, from the raw data, in one call. Every screen reads its numbers from here.
export function derive({ data, meId, memberIds, today }) {
  const n = homeNumbers({ meId, memberIds, expenses: data.expenses, shares: data.shares, payments: data.payments, bills: data.bills, today })
  const rows = activityRows({ expenses: data.expenses, bills: data.bills, payments: data.payments, memberIds })
  const month = monthSummary(spendRows(rows), data.shares, meId, memberIds, monthKeyOf(today))
  const billShare = Object.fromEntries(data.bills.map((b) => [b.id, billShares(b.amount_cents, memberIds)[meId] ?? 0]))
  return {
    numbers: n,
    head: headline(n.total),
    people: n.iOwe, // the list of people I owe: Home rows and the Settle up sheet both use exactly this
    rows,
    month,
    billShare,
  }
}
