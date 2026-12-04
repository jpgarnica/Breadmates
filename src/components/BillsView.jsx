import { useState } from 'react'
import Avatar from './Avatar.jsx'
import ConfirmSheet from './ConfirmSheet.jsx'
import { CalendarIcon, CheckIcon, TrashIcon } from './icons.jsx'
import Sheet from './Sheet.jsx'
import { useToast } from './Toast.jsx'
import { EmptyState } from './ui.jsx'
import { APP_NAME } from '../config/app.js'
import { useAuth } from '../lib/auth.jsx'
import { billShares, paidSummary, todayISO } from '../lib/bills.js'
import { deleteBill, markBillSharePaid } from '../lib/data.js'
import { dueText } from '../lib/dates.js'
import { buildICS } from '../lib/ics.js'
import { billState } from '../lib/insights.js'

const whole = (cents) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` // exact cents, so it always matches Home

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

// Sort: overdue first (most overdue first), then soonest due, paid last.
export function sortBills(bills, userId, today) {
  const rank = { overdue: 0, upcoming: 1, paid: 2 }
  return [...bills].sort((a, b) => {
    const ra = rank[billState({ bill: a, userId, today })]
    const rb = rank[billState({ bill: b, userId, today })]
    return ra - rb || a.due_date.localeCompare(b.due_date)
  })
}

// The Bills segment of Expenses: three kinds of card (overdue, upcoming, paid by you).
export default function BillsView({ bills }) {
  const { members, userId } = useAuth()
  const toast = useToast()
  const [busyId, setBusyId] = useState('')
  const [menu, setMenu] = useState(null) // the bill whose options are open
  const [deleting, setDeleting] = useState(null)
  const today = todayISO()
  const memberIds = members.map((m) => m.user_id)

  async function payMine(bill) {
    setBusyId(bill.id)
    try {
      await markBillSharePaid(bill.id, userId)
      toast.show(`Marked your share of ${bill.name} as paid.`)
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
    } catch (err) {
      toast.show(err.message, 'error')
    }
  }

  if (bills.length === 0) {
    return (
      <div className="v-soft pad">
        <EmptyState icon={CalendarIcon} title="No bills yet" hint="Tap the green + to add rent or a utility." />
      </div>
    )
  }

  return (
    <div className="v-stack gap10">
      {sortBills(bills, userId, today).map((bill) => {
        const state = billState({ bill, userId, today })
        const sum = paidSummary(bill.paidIds, memberIds)
        const share = billShares(bill.amount_cents, memberIds)[userId] ?? 0
        const pct = sum.total ? Math.round((sum.paid / sum.total) * 100) : 0
        return (
          <div key={bill.id} className={`v-bill ${state}`}>
            <button type="button" className="v-bill-head" onClick={() => setMenu(bill)} aria-label={`${bill.name} options`}>
              <span className="nm">{bill.name}</span>
              <span className="st">{sum.paid === sum.total && bill.due_date < today ? 'Paid' : dueText(bill.due_date)}</span>
            </button>
            <div className="v-bill-amt">
              <span className="big">{whole(share)}</span>
              <span className="of">your share of {whole(bill.amount_cents)}</span>
            </div>
            <div className="bill-bar">
              <div style={{ width: `${pct}%` }} />
            </div>
            <div className={`faces ${state === 'paid' ? 'last' : ''}`}>
              {members.map((m) => {
                const paid = summary(sum, m.user_id)
                return (
                  <div key={m.user_id} className="face" aria-label={`${m.display_name} ${paid ? 'has paid' : 'has not paid'}`}>
                    <Avatar userId={m.user_id} size={34} faded={!paid} />
                    {paid && (
                      <span className="tick" aria-hidden="true">
                        <CheckIcon size={8} strokeWidth={4} />
                      </span>
                    )}
                  </div>
                )
              })}
              <span className="grow" />
              <span className="count">{sum.text}</span>
            </div>
            {state !== 'paid' && (
              <button type="button" className="v-bill-btn" disabled={busyId === bill.id} onClick={() => payMine(bill)}>
                Mark my share paid
              </button>
            )}
          </div>
        )
      })}

      <Sheet open={Boolean(menu)} onClose={() => setMenu(null)} label="Bill options">
        {menu && (
          <div className="stack">
            <h2 className="sheet-title">{menu.name}</h2>
            <button
              type="button"
              className="v-opt"
              onClick={() => {
                downloadFile(`${slug(menu.name)}.ics`, buildICS([menu]))
                setMenu(null)
              }}
            >
              <CalendarIcon size={20} /> Add this bill to calendar
            </button>
            <button
              type="button"
              className="v-opt"
              onClick={() => {
                downloadFile(`${slug(APP_NAME)}-bills.ics`, buildICS(bills))
                setMenu(null)
              }}
            >
              <CalendarIcon size={20} /> Add all bills to calendar
            </button>
            <p className="muted small-text">Adds your bill due dates to Apple/Google Calendar.</p>
            <button
              type="button"
              className="v-opt danger"
              onClick={() => {
                setDeleting(menu)
                setMenu(null)
              }}
            >
              <TrashIcon size={20} /> Delete bill
            </button>
          </div>
        )}
      </Sheet>
      <ConfirmSheet target={deleting} title="Delete this bill?" body={deleting ? `${deleting.name} and who has paid will be removed.` : ''} onConfirm={remove} onCancel={() => setDeleting(null)} />
    </div>
  )
}

const summary = (sum, id) => sum.paidIds.has(id)
