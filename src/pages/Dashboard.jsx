import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExpenseRow, SettleRow } from '../components/ActivityRows.jsx'
import Avatar, { AvatarRow } from '../components/Avatar.jsx'
import BellButton from '../components/BellButton.jsx'
import ChatButton from '../components/ChatButton.jsx'
import { CheckIcon } from '../components/icons.jsx'
import Scroll from '../components/Scroll.jsx'
import SettleSheet from '../components/SettleSheet.jsx'
import { useToast } from '../components/Toast.jsx'
import { Skeleton } from '../components/ui.jsx'
import { currentBills, isBillPaidByAll } from '../lib/activity.js'
import { useAuth } from '../lib/auth.jsx'
import { billShares, paidSummary, todayISO } from '../lib/bills.js'
import { markBillSharePaid, sendMessage } from '../lib/data.js'
import { dayDiff, friendlyMonthDay } from '../lib/dates.js'
import { demoToday } from '../lib/demoClock.js'
import { useHousehold } from '../lib/household.jsx'
import { derive } from '../lib/ledger.js'

// Dollars and cents split for the big number: "$47" and ".05".
export function Money({ cents, big, small }) {
  const abs = Math.abs(cents)
  return (
    <>
      <span className={big}>${Math.floor(abs / 100).toLocaleString('en-US')}</span>
      <span className={small}>.{String(abs % 100).padStart(2, '0')}</span>
    </>
  )
}
export const dollars = (cents) => `$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const wholeDollars = (cents) => `$${Math.round(Math.abs(cents) / 100).toLocaleString('en-US')}`

// "Comet Apartments · Unit 3301"
export const shortHouse = (household) => {
  if (!household) return ''
  const name = household.name.replace(/ Common /, ' ')
  return household.unit ? `${name} · Unit ${household.unit}` : name
}

// "due in 4 days", "due today", "due Dec 20" for far away dates, "was due Nov 29" when past.
export function dueWords(dueDate, today) {
  const d = dayDiff(today, dueDate)
  if (d < 0) return `was due ${friendlyMonthDay(dueDate)}`
  if (d === 0) return 'due today'
  if (d === 1) return 'due in 1 day'
  return d <= 14 ? `due in ${d} days` : `due ${friendlyMonthDay(dueDate)}`
}

export default function Dashboard() {
  const { household, members, me, userId, nameOf } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, loading, error } = useHousehold()
  const [settling, setSettling] = useState(false)
  const [busyBill, setBusyBill] = useState('')

  if (error) return <Scroll><div className="alert error">{error}</div></Scroll>
  if (loading && !data) return <Scroll><Skeleton rows={4} height={96} /></Scroll>

  const memberIds = members.map((m) => m.user_id)
  const today = todayISO()
  const now = demoToday()
  const { numbers: n, head, people, rows: allRows } = derive({ data, meId: userId, memberIds, today })
  const first = (me?.display_name ?? '').split(' ')[0]
  const owedPeople = Object.entries(n.balances).filter(([, c]) => c > 0)

  // Remind: a short message to each roommate who owes me.
  async function remind() {
    if (owedPeople.length === 0) return toast.show('Nobody owes you right now.')
    try {
      for (const [id, cents] of owedPeople) await sendMessage({ senderId: userId, recipientId: id, body: `Friendly reminder: you owe me ${dollars(cents)}.` })
      toast.show(`Reminded ${owedPeople.map(([id]) => nameOf(id)).join(', ')}.`)
    } catch (err) {
      toast.show(err.message, 'error')
    }
  }

  async function payShare(e, bill) {
    e.stopPropagation()
    setBusyBill(bill.id)
    try {
      await markBillSharePaid(bill.id, userId)
      toast.show(`Marked your share of ${bill.name} as paid.`)
    } catch (err) {
      toast.show(err.message, 'error')
    } finally {
      setBusyBill('')
    }
  }

  const late = n.overdueBills.slice(0, 2)
  const lateIds = new Set(n.overdueBills.map((b) => b.id))
  const rows = people.slice(0, 2)
  const more = people.length - rows.length
  // Coming up: the next 2 bills not paid by everyone yet. An overdue bill I have not paid is in the red card above, not here.
  const coming = currentBills(data.bills)
    .filter((b) => !isBillPaidByAll(b, memberIds) && !lateIds.has(b.id) && !(b.paidIds ?? []).includes(userId))
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 2)
  const recent = allRows.filter((r) => r.kind !== 'bill').slice(0, 2) // expenses and settle-ups

  return (
    <Scroll>
      <div className="v-brand">
        <span className="word">Breadmates</span>
      </div>

      <div className="v-greet">
        <Avatar userId={userId} size={44} ring style={{ boxShadow: '0 0 0 2px #D9E2DC' }} />
        <div className="grow">
          <div className="v-hi">Hi, {first}</div>
          <div className="v-sub">{shortHouse(household)}</div>
        </div>
        <ChatButton />
        <BellButton />
      </div>

      <div className="v-stack">
        <div className="v-hero">
          <div className="between">
            <div className="v-hero-label">{head.label}</div>
            <AvatarRow names={members.map((m) => m.display_name)} size={26} ring="dark" />
          </div>
          <div className="v-big">
            {head.state === 'settled' ? (
              <span className="v-check">
                <CheckIcon size={34} />
              </span>
            ) : (
              <Money cents={head.cents} big="v-big-n" small="v-big-c" />
            )}
          </div>
          <div className="v-cols">
            <div className="col">
              <div className="k">You owe</div>
              <div className="v">{dollars(n.owe)}</div>
            </div>
            <div className="vl" />
            <div className="col">
              <div className="k">Owed to you</div>
              <div className="v green">{dollars(n.owed)}</div>
            </div>
          </div>
          <div className="v-actions">
            <button type="button" className="v-btn-green" onClick={() => setSettling(true)}>
              Settle up
            </button>
            <button type="button" className="v-btn-glass" onClick={remind}>
              Remind
            </button>
          </div>
        </div>

        {late.map((b) => {
          const sum = paidSummary(b.paidIds, memberIds)
          const days = dayDiff(b.due_date, today)
          const share = billShares(b.amount_cents, memberIds)[userId] ?? 0
          const pct = sum.total ? sum.paid / sum.total : 0
          return (
            <button key={b.id} type="button" className="v-overdue" onClick={() => navigate('/expenses?seg=bills')}>
              <div className="left">
                <div className="nm">{b.name}</div>
                <div className="amt">{dollars(share)}</div>
                <div className="late">
                  You're {days} {days === 1 ? 'day' : 'days'} overdue
                </div>
              </div>
              <div className="right">
                <svg width="48" height="48" viewBox="0 0 36 36" aria-hidden="true">
                  <circle cx="18" cy="18" r="14" fill="none" stroke="#F4BDB8" strokeWidth="4.5" />
                  <circle cx="18" cy="18" r="14" fill="none" stroke="#C62A1E" strokeWidth="4.5" strokeLinecap="round" strokeDasharray={`${(88 * pct).toFixed(1)} 88`} transform="rotate(-90 18 18)" />
                </svg>
                <div className="paid">{sum.text}</div>
              </div>
            </button>
          )
        })}
        {n.overdueBills.length > late.length && (
          <button type="button" className="v-link" onClick={() => navigate('/expenses?seg=bills')}>
            See all bills
          </button>
        )}

        {rows.length > 0 && (
          <div className="v-soft who-pays">
            {rows.map((p) => (
              <button key={p.userId} type="button" className="v-row" onClick={() => navigate('/expenses')}>
                <Avatar userId={p.userId} size={36} />
                <span className="grow nm">You owe {nameOf(p.userId)}</span>
                <span className="v-chip red">{dollars(p.cents)}</span>
              </button>
            ))}
            {more > 0 ? (
              <button type="button" className="v-more" onClick={() => navigate('/expenses')}>
                {more} more · See all
              </button>
            ) : (
              <div className="v-end" />
            )}
          </div>
        )}
      </div>

      {coming.length > 0 && (
        <section className="home-section" aria-label="Coming up">
          <div className="v-label">COMING UP</div>
          <div className="v-stack gap10">
            {coming.map((b) => {
              const sum = paidSummary(b.paidIds, memberIds)
              const share = billShares(b.amount_cents, memberIds)[userId] ?? 0
              return (
                <div key={b.id} className="v-coming" role="button" tabIndex={0} onClick={() => navigate('/expenses?seg=bills')} onKeyDown={(e) => e.key === 'Enter' && navigate('/expenses?seg=bills')}>
                  <div className="top">
                    <span className="nm">{b.name}</span>
                    <span className="due">{dueWords(b.due_date, today)}</span>
                  </div>
                  <div className="mid">
                    <span className="amt">{dollars(share)}</span>
                    <span className="of">your share</span>
                    <span className="grow" />
                    <span className="count">{sum.text}</span>
                  </div>
                  <button type="button" className="v-coming-btn" disabled={busyBill === b.id} onClick={(e) => payShare(e, b)}>
                    Mark my share paid
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <section className="home-section" aria-label="Recent">
        <div className="between">
          <div className="v-label">RECENT</div>
          <button type="button" className="v-link" onClick={() => navigate('/expenses')}>
            See all
          </button>
        </div>
        <div className="v-soft rows">
          {recent.length === 0 && <div className="muted pad8">No expenses yet. Tap the green + to add one.</div>}
          {recent.map((r) =>
            r.kind === 'settle' ? (
              <SettleRow key={r.id} row={r} userId={userId} nameOf={nameOf} />
            ) : (
              <ExpenseRow key={r.id} row={r} shares={data.shares} disputes={data.disputes} userId={userId} nameOf={nameOf} onOpen={() => navigate('/expenses')} now={now} balances={n.balances} showShare />
            )
          )}
        </div>
      </section>

      <SettleSheet open={settling} onClose={() => setSettling(false)} rows={people} householdId={household.id} meId={userId} nameOf={nameOf} />
    </Scroll>
  )
}
