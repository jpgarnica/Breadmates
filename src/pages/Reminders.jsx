import { useState } from 'react'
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
  if (loading && !bills) return <div className="muted">Loading…</div>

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

  return (
    <div className="stack">
      <div className="row between wrap">
        <h1>Reminders</h1>
        <button
          className="btn"
          disabled={!bills.length}
          onClick={() => downloadFile(`${slug(APP_NAME)}-bills.ics`, buildICS(bills))}
        >
          Download all (.ics)
        </button>
      </div>
      {notice && <div className="alert ok">{notice}</div>}
      {rowError && <div className="alert error">{rowError}</div>}

      <div className="card">
        {bills.length === 0 ? (
          <div className="empty">No bills yet. Add rent or a utility below.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Bill</th>
                <th className="num">Total</th>
                <th className="num">Your share</th>
                <th>Due</th>
                <th>Repeats</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {bills.map((bill) => {
                const status = billStatus(bill.due_date, today)
                const following = followingDueDate(bill.due_date, bill.recurrence)
                return (
                  <tr key={bill.id}>
                    <td>
                      <strong>{bill.name}</strong>
                    </td>
                    <td className="num money">{formatCents(bill.amount_cents)}</td>
                    <td className="num money">{formatCents(myShare(bill))}</td>
                    <td>
                      {bill.due_date}{' '}
                      <span className={`badge ${status.state === 'overdue' ? 'late' : status.state === 'due-soon' ? 'soon' : ''}`}>
                        {status.label}
                      </span>
                      {following && <div className="muted">then {following}</div>}
                    </td>
                    <td>{bill.recurrence === 'none' ? 'One time' : bill.recurrence}</td>
                    <td>
                      <div className="row wrap">
                        <button className="btn small" onClick={() => downloadFile(`${slug(bill.name)}.ics`, buildICS([bill]))}>
                          Add to calendar
                        </button>
                        <button className="btn small primary" onClick={() => paid(bill)}>
                          Mark paid
                        </button>
                        <button className="btn small danger" onClick={() => remove(bill)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <p className="muted">Shares assume an equal split between all {members.length} roommates.</p>
      </div>

      <form className="card stack" onSubmit={submit}>
        <h2>Add a bill</h2>
        <div className="grid2">
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Electric" />
          </label>
          <label>
            Amount (USD)
            <input value={amountText} onChange={(e) => setAmountText(e.target.value)} inputMode="decimal" placeholder="135.00" />
          </label>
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
        <div>
          <button className="btn primary" type="submit">
            Add bill
          </button>
        </div>
      </form>
    </div>
  )
}
