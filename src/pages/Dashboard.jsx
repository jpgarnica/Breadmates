import { useState } from 'react'
import { Link } from 'react-router-dom'
import Avatar from '../components/Avatar.jsx'
import { ArrowRightIcon, CheckIcon } from '../components/icons.jsx'
import { NoticeToast } from '../components/Toast.jsx'
import { CategoryIcon, Skeleton } from '../components/ui.jsx'
import { computeBalances, settleUp } from '../lib/balances.js'
import { fetchBills, fetchLedger, fetchShopping, recordPayment, useAsync } from '../lib/data.js'
import { dueText, friendlyDate } from '../lib/dates.js'
import { myPositionOnExpense } from '../lib/expenseView.js'
import { formatCents } from '../lib/money.js'
import { useAuth } from '../lib/auth.jsx'

export default function Dashboard() {
  const { household, members, userId, nameOf } = useAuth()
  const { data, loading, error, reload } = useAsync(
    async () => {
      const [ledger, bills, shopping] = await Promise.all([fetchLedger(household.id), fetchBills(household.id), fetchShopping(household.id)])
      return { ...ledger, bills, shopping: shopping.items }
    },
    [household.id]
  )
  const [busyKey, setBusyKey] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  if (error) return <div className="alert error">{error}</div>
  if (loading && !data) return <Skeleton rows={4} height={96} />

  const net = computeBalances({ memberIds: members.map((m) => m.user_id), expenses: data.expenses, shares: data.shares, payments: data.payments })
  const myNet = net[userId] ?? 0
  // Only the payments that involve me.
  const mine = settleUp(net).filter((t) => t.from === userId || t.to === userId)
  const tone = myNet > 0 ? 'pos' : myNet < 0 ? 'neg' : ''
  const bills = data.bills.slice(0, 2)
  const recent = data.expenses.slice(0, 3)
  const toBuy = data.shopping.filter((i) => !i.bought).length

  async function settle(t) {
    const key = `${t.from}-${t.to}`
    setActionError('')
    setBusyKey(key)
    try {
      await recordPayment({ householdId: household.id, fromUser: t.from, toUser: t.to, amountCents: t.cents })
      setNotice(`Marked ${formatCents(t.cents)} to ${nameOf(t.to)} as settled.`)
      await reload()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusyKey('')
    }
  }

  return (
    <div className="stack tight">
      <NoticeToast text={notice} />
      <NoticeToast text={actionError} tone="error" />

      <div className={`card hero ${myNet > 0 ? 'owed' : myNet < 0 ? 'owe' : ''}`}>
        <div className={`hero-label ${tone}`}>{myNet > 0 ? 'You are owed' : myNet < 0 ? 'You owe' : 'You are all settled up'}</div>
        <div className={`hero-num ${tone}`}>{formatCents(Math.abs(myNet))}</div>
        {myNet === 0 && (
          <div className="who-line muted">
            <CheckIcon size={18} /> Nobody owes anybody right now.
          </div>
        )}
      </div>

      {mine.length > 0 && (
        <div className="card compact">
          <div className="list">
            {mine.map((t) => {
              const iPay = t.from === userId
              const other = iPay ? t.to : t.from
              return (
                <div key={`${t.from}-${t.to}`} className="row-item slim">
                  <Avatar userId={other} size={36} />
                  <div className="row-main">
                    <div className="row-title">{nameOf(other)}</div>
                    <div className="row-sub">{iPay ? 'you owe' : 'owes you'} {formatCents(t.cents)}</div>
                  </div>
                  {iPay && (
                    <button type="button" className="btn small primary" disabled={busyKey === `${t.from}-${t.to}`} onClick={() => settle(t)}>
                      Settle
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="section-head">
        <span className="section-title">Coming up</span>
        <Link to="/reminders" className="link-more">See all</Link>
      </div>
      <div className="card compact">
        {bills.length === 0 ? (
          <div className="muted">No bills coming up.</div>
        ) : (
          <div className="list">
            {bills.map((b) => (
              <div key={b.id} className="row-item slim">
                <div className="row-main">
                  <div className="row-title">{b.name}</div>
                  <div className={`row-sub ${dueText(b.due_date).includes('overdue') ? 'neg' : ''}`}>{dueText(b.due_date)}</div>
                </div>
                <span className="money">{formatCents(b.amount_cents)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="section-head">
        <span className="section-title">Latest</span>
        <Link to="/expenses" className="link-more">See all</Link>
      </div>
      <div className="card compact">
        {recent.length === 0 ? (
          <div className="muted">Nothing yet. Tap the green + to add an expense.</div>
        ) : (
          <div className="list">
            {recent.map((e) => {
              const pos = myPositionOnExpense(e, data.shares, userId)
              return (
                <div key={e.id} className="row-item slim">
                  <CategoryIcon category={e.category} size={36} />
                  <div className="row-main">
                    <div className="row-title">{e.description}</div>
                    <div className="row-sub">{nameOf(e.paid_by)} · {friendlyDate(e.created_at)}</div>
                  </div>
                  <div className="row-end">
                    <span className="expense-amount">{formatCents(e.amount_cents)}</span>
                    {pos.kind !== 'none' && <span className={`pos-line ${pos.kind}`}>{pos.kind === 'owe' ? `you owe ${formatCents(pos.cents)}` : `you're owed ${formatCents(pos.cents)}`}</span>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <Link to="/shopping" className="card compact link-row">
        <span>{toBuy === 0 ? 'Shopping list is empty' : `${toBuy} ${toBuy === 1 ? 'item' : 'items'} on the shopping list`}</span>
        <ArrowRightIcon size={20} />
      </Link>
    </div>
  )
}
