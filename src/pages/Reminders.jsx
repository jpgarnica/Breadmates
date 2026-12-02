import { useState } from 'react'
import { CalendarIcon } from '../components/icons.jsx'
import { NoticeToast } from '../components/Toast.jsx'
import { EmptyState, Skeleton } from '../components/ui.jsx'
import { APP_NAME } from '../config/app.js'
import { useAuth } from '../lib/auth.jsx'
import { addBill, deleteBill, fetchBills, markBillPaid, useAsync } from '../lib/data.js'
import { billStatus, followingDueDate, isValidISODate, todayISO } from '../lib/bills.js'
import { buildICS } from '../lib/ics.js'
import { formatCents, parseDollarsToCents, splitEvenly } from '../lib/money.js'

function downloadFile(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bill'

export default function Reminders() {
  const { household, members, userId } = useAuth()
  const { data: bills, loading, error, reload } = useAsync(() => fetchBills(household.id), [household.id])
  const today = todayISO()

  const [name, setName] = useState('')
  const [amountText, setAmountText] = useState('')
  const [dueDate, setDueDate] = useState(today)
  const [recurrence, setRecurrence] = useState('monthly')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [rowError, setRowError] = useState('')

  if (error) return <div className="alert error">{error}</div>
  if (loading && !bills) return <Skeleton rows={3} height={140} />

  const memberIds = members.map((m) => m.user_id)
  const myShare = (bill) => splitEvenly(bill.amount_cents, memberIds).find((s) => s.userId === userId)?.cents ?? 0

  async function submit(e) {
    e.preventDefault()
    setFormError('')
    setNotice('')
    const cleanName = name.trim()
    const cents = parseDollarsToCents(amountText)
    if (!cleanName) return setFormError('Give the bill a name, like "Electric".')
    if (cents === null || cents <= 0) return setFormError('Enter the amount as a number above $0, like 135.50.')
    if (cents > 10000000) return setFormError('That amount is over $100,000. Check for a typo.')
    if (!isValidISODate(dueDate)) return setFormError('Pick a due date.')
    try {
      await addBill({ householdId: household.id, name: cleanName, amountCents: cents, dueDate, recurrence })
      setName('')
      setAmountText('')
      setNotice(`Added ${cleanName}.`)
      reload()
    } catch (err) {
      setFormError(err.message)
    }
  }

  async function paid(bill) {
    setRowError('')
    setNotice('')
    try {
      const next = followingDueDate(bill.due_date, bill.recurrence)
      await markBillPaid(bill, next)
      setNotice(next ? `${bill.name} marked paid. Next due ${next}.` : `${bill.name} marked paid and removed.`)
      reload()
    } catch (err) {
      setRowError(err.message)
    }
  }

  async function remove(bill) {
    setRowError('')
    try {
      await deleteBill(bill.id)
      reload()
    } catch (err) {
      setRowError(err.message)
    }
  }

  // Soonest due date first.
  const sorted = [...bills].sort((a, b) => a.due_date.localeCompare(b.due_date))

  return (
    <div className="stack">
      <NoticeToast text={notice} />
      <NoticeToast text={rowError} tone="error" />
      <div className="page-head">
        <h1>Bills</h1>
        <button type="button" className="btn small" disabled={!bills.length} onClick={() => downloadFile(`${slug(APP_NAME)}-bills.ics`, buildICS(bills))}>
          <CalendarIcon size={18} /> Download all (.ics)
        </button>
      </div>

      {bills.length === 0 ? (
        <div className="card">
          <EmptyState icon={CalendarIcon} title="No bills yet" hint="Add rent or a utility below." />
        </div>
      ) : (
        sorted.map((bill) => {
          const status = billStatus(bill.due_date, today)
          const following = followingDueDate(bill.due_date, bill.recurrence)
          return (
            <div key={bill.id} className={`card bill-card ${status.state === 'overdue' ? 'late' : status.state === 'due-soon' ? 'soon' : ''}`}>
              <div className="bill-top">
                <span className="empty-icon" style={{ width: 44, height: 44 }}>
                  <CalendarIcon size={22} />
                </span>
                <div className="row-main">
                  <div className="row-title">{bill.name}</div>
                  <div className="row-sub">
                    Due {bill.due_date} · {bill.recurrence === 'none' ? 'one time' : bill.recurrence}
                  </div>
                </div>
                <div className="row-end">
                  <div className="bill-amount">{formatCents(bill.amount_cents)}</div>
                  <div className="row-sub">your share {formatCents(myShare(bill))}</div>
                </div>
              </div>
              <div className="row wrap">
                <span className={`badge ${status.state === 'overdue' ? 'late' : status.state === 'due-soon' ? 'soon' : ''}`}>{status.label}</span>
                {following && <span className="muted small-text">then {following}</span>}
              </div>
              <div className="bill-actions">
                <button type="button" className="btn primary small" onClick={() => downloadFile(`${slug(bill.name)}.ics`, buildICS([bill]))}>
                  <CalendarIcon size={18} /> Add to calendar
                </button>
                <button type="button" className="btn small" onClick={() => paid(bill)}>
                  Mark paid
                </button>
                <button type="button" className="btn small ghost danger" onClick={() => remove(bill)}>
                  Delete
                </button>
              </div>
            </div>
          )
        })
      )}
      {bills.length > 0 && <p className="muted small-text">Shares assume an equal split between all {members.length} roommates.</p>}

      <div className="section-title">Add a bill</div>
      <form className="card stack" onSubmit={submit}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Electric" />
        </label>
        <label>
          Amount (USD)
          <input value={amountText} onChange={(e) => setAmountText(e.target.value)} inputMode="decimal" placeholder="135.00" />
        </label>
        <div className="two-col">
          <label>
            Next due date
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
          <label>
            Repeats
            <select value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
              <option value="none">One time</option>
            </select>
          </label>
        </div>
        {formError && <div className="alert error">{formError}</div>}
        <button className="btn primary big" type="submit">
          Add bill
        </button>
      </form>
    </div>
  )
}
