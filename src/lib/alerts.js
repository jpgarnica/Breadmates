// Alerts for the bell. Derived live from the bills and the logged-in user. There is no alerts table.
import { billShares } from './bills.js'
import { dayDiff } from './dates.js'

const dayWord = (n) => `${n} ${n === 1 ? 'day' : 'days'}`
const dollars = (cents) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// Only bills I have NOT paid my share of. Overdue first (most overdue first), then calm ones by soonest due date.
// Returns { alerts: [{ id, billId, name, kind: 'overdue' | 'calm', days, title, sub }], hasOverdue }.
export function alertsFor({ bills, userId, memberIds, today }) {
  const alerts = bills
    .filter((b) => !(b.paidIds ?? []).includes(userId))
    .map((b) => {
      const days = dayDiff(today, b.due_date) // negative once it is past due
      const share = billShares(b.amount_cents, memberIds)[userId] ?? 0
      const sub = `Your share is ${dollars(share)}`
      if (days < 0) return { id: b.id, billId: b.id, name: b.name, kind: 'overdue', days, title: `${b.name} is ${dayWord(-days)} overdue`, sub, due: b.due_date }
      const title = days === 0 ? `${b.name} is due today` : `${b.name} is due in ${dayWord(days)}`
      return { id: b.id, billId: b.id, name: b.name, kind: 'calm', days, title, sub, due: b.due_date }
    })
    .sort((a, b) => (a.kind === b.kind ? a.due.localeCompare(b.due) : a.kind === 'overdue' ? -1 : 1))
  return { alerts, hasOverdue: alerts.some((a) => a.kind === 'overdue') }
}
