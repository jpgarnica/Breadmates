import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { billStatus, todayISO } from '../lib/bills.js'
import { fetchBills, useAsync } from '../lib/data.js'
import { formatCents } from '../lib/money.js'

// Shows bills that are overdue or due within 3 days. Stays hidden if there is nothing to remind about
// or if bills cannot be loaded, so it never blocks the dashboard.
export default function ReminderBanner() {
  const { household } = useAuth()
  const { data: bills } = useAsync(() => fetchBills(household.id), [household.id])
  if (!bills) return null
  const today = todayISO()
  const due = bills
    .map((b) => ({ bill: b, status: billStatus(b.due_date, today) }))
    .filter((x) => x.status.state !== 'upcoming')
  if (due.length === 0) return null

  return (
    <div className="alert warn stack" role="status">
      <strong>Bill reminders</strong>
      <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
        {due.map(({ bill, status }) => (
          <li key={bill.id} className={status.state === 'overdue' ? 'neg' : ''}>
            {bill.name} ({formatCents(bill.amount_cents)}): {status.label}
          </li>
        ))}
      </ul>
      <Link to="/reminders">Open reminders</Link>
    </div>
  )
}
