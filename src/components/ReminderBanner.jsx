import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { billStatus, todayISO } from '../lib/bills.js'
import { fetchBills, useAsync } from '../lib/data.js'
import { formatCents } from '../lib/money.js'
import { BellIcon } from './icons.jsx'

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
    <div className="reminder-card" role="status">
      <span className="reminder-icon">
        <BellIcon size={22} />
      </span>
      <div className="reminder-body">
        <strong>Bills need your attention</strong>
        <ul>
          {due.map(({ bill, status }) => (
            <li key={bill.id}>
              <span>
                {bill.name} <span className="muted">({formatCents(bill.amount_cents)})</span>
              </span>
              <span className={`badge ${status.state === 'overdue' ? 'late' : 'soon'}`}>{status.label}</span>
            </li>
          ))}
        </ul>
        <Link to="/reminders" className="reminder-link">
          Open reminders
        </Link>
      </div>
    </div>
  )
}
