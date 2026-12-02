import { useState } from 'react'
import ConfirmSheet from '../components/ConfirmSheet.jsx'
import Avatar from '../components/Avatar.jsx'
import { CalendarIcon, CheckIcon, PlusIcon } from '../components/icons.jsx'
import Sheet from '../components/Sheet.jsx'
import { useToast } from '../components/Toast.jsx'
import { EmptyState, Skeleton } from '../components/ui.jsx'
import { APP_NAME } from '../config/app.js'
import { useAuth } from '../lib/auth.jsx'
import { addBill, deleteBill, fetchBills, markBillSharePaid, useAsync } from '../lib/data.js'
import { billShares, isValidISODate, paidSummary, todayISO } from '../lib/bills.js'
import { dueText, friendlyDate } from '../lib/dates.js'
import { buildICS } from '../lib/ics.js'
import { formatCents, parseDollarsToCents } from '../lib/money.js'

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
  const { household, members, userId, nameOf } = useAuth()
  const toast = useToast()
  const { data: bills, loading, error, reload } = useAsync(() => fetchBills(household.id), [household.id])
  const [adding, setAdding] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [deleting, setDeleting] = useState(null)

  if (error) return <div className="alert error">{error}</div>
  if (loading && !bills) return <Skeleton rows={3} height={140} />

  const memberIds = members.map((m) => m.user_id)
  const sorted = [...bills].sort((a, b) => a.due_date.localeCompare(b.due_date))

  async function payMine(bill) {
    setBusyId(bill.id)
    try {
      await markBillSharePaid(bill.id, userId)
      toast.show(`Marked your share of ${bill.name} as paid.`)
      await reload()
    } catch (err) {
      toast.show(err.message, 'error')
    } finally {
      setBusyId('')
    }
  }

  async function remove(bill) {
    setDeleting(null)
    try {
      await deleteBill(bill.id)
      reload()
    } catch (err) {
      toast.show(err.message, 'error')
    }
  }

  return (
    <div className="stack tight">
      <div className="page-head">
        <h1 className="page-title">Bills</h1>
        <button type="button" className="btn small primary" onClick={() => setAdding(true)}>
          <PlusIcon size={18} /> Add bill
        </button>
      </div>

      {bills.length === 0 ? (
        <div className="card">
          <EmptyState icon={CalendarIcon} title="No bills yet" hint="Add rent or a utility." />
        </div>
      ) : (
        sorted.map((bill) => {
          const shares = billShares(bill.amount_cents, memberIds)
          const summary = paidSummary(bill.paidIds, memberIds)
          const iPaid = summary.paidIds.has(userId)
          const due = dueText(bill.due_date)
          return (
            <div key={bill.id} className={`card bill-poll ${iPaid ? 'mine-paid' : ''}`}>
              <div className="bp-top">
                <span className="bp-check" aria-hidden="true">
                  <CheckIcon size={18} />
                </span>
                <span className="bp-name">{bill.name}</span>
                <span className="bp-count">{summary.text}</span>
              </div>
              <div className="bp-people">
                {members.map((m) => {
                  const paid = summary.paidIds.has(m.user_id)
                  const canNudge = !paid && m.user_id !== userId
                  const face = (
                    <>
                      <span className={`bp-face ${paid ? 'paid' : 'unpaid'}`}>
                        <Avatar userId={m.user_id} size={38} />
                        {paid && (
                          <span className="bp-tick" aria-hidden="true">
                            <CheckIcon size={11} />
                          </span>
                        )}
                      </span>
                      <span className="bp-first">{m.display_name}</span>
                    </>
                  )
                  return canNudge ? (
                    <button key={m.user_id} type="button" className="bp-person" aria-label={`${m.display_name} has not paid. Tap to nudge.`} onClick={() => toast.show(`Nudged ${nameOf(m.user_id)} to pay their share of ${bill.name}.`)}>
                      {face}
                    </button>
                  ) : (
                    <div key={m.user_id} className="bp-person" aria-label={`${m.display_name} ${paid ? 'has paid' : 'has not paid'}`}>
                      {face}
                    </div>
                  )
                })}
              </div>
              <div className="bp-bottom">
                <div>
                  <div className="bp-share">Your share {formatCents(shares[userId] ?? 0)}</div>
                  <div className="muted small-text">
                    of {formatCents(bill.amount_cents)} · due {friendlyDate(bill.due_date)} ·{' '}
                    <span className={due.includes('overdue') ? 'neg' : ''}>{due}</span>
                  </div>
                </div>
                {iPaid ? (
                  <span className="badge ai bp-paid">
                    <CheckIcon size={14} /> You paid
                  </span>
                ) : (
                  <button type="button" className="btn primary small" disabled={busyId === bill.id} onClick={() => payMine(bill)}>
                    Mark my share paid
                  </button>
                )}
              </div>
              <button type="button" className="link-quiet" onClick={() => setDeleting(bill)}>
                Delete bill
              </button>
            </div>
          )
        })
      )}

      {bills.length > 0 && (
        <div className="cal-line">
          <button type="button" className="btn small" onClick={() => downloadFile(`${slug(APP_NAME)}-bills.ics`, buildICS(bills))}>
            <CalendarIcon size={18} /> Add to calendar
          </button>
          <span className="muted small-text">Adds your bill due dates to Apple/Google Calendar.</span>
        </div>
      )}

      <ConfirmSheet target={deleting} title="Delete this bill?" body={deleting ? `${deleting.name} and who has paid will be removed.` : ''} onConfirm={remove} onCancel={() => setDeleting(null)} />

      <Sheet open={adding} onClose={() => setAdding(false)} label="Add a bill" tall>
        {adding && <AddBill householdId={household.id} onDone={() => { setAdding(false); reload() }} toast={toast} />}
      </Sheet>
    </div>
  )
}

function AddBill({ householdId, onDone, toast }) {
  const [name, setName] = useState('')
  const [amountText, setAmountText] = useState('')
  const [dueDate, setDueDate] = useState(todayISO())
  const [recurrence, setRecurrence] = useState('monthly')
  const [formError, setFormError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setFormError('')
    const cleanName = name.trim()
    const cents = parseDollarsToCents(amountText)
    if (!cleanName) return setFormError('Give the bill a name, like "Electric".')
    if (cents === null || cents <= 0) return setFormError('Enter the amount as a number above $0, like 135.50.')
    if (cents > 10000000) return setFormError('That amount is over $100,000. Check for a typo.')
    if (!isValidISODate(dueDate)) return setFormError('Pick a due date.')
    try {
      await addBill({ householdId, name: cleanName, amountCents: cents, dueDate, recurrence })
      toast.show(`Added ${cleanName}.`)
      onDone()
    } catch (err) {
      setFormError(err.message)
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <h2 className="sheet-title">Add a bill</h2>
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
  )
}
