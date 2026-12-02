import { useState } from 'react'
import Avatar from '../components/Avatar.jsx'
import { ArrowRightIcon, CheckIcon } from '../components/icons.jsx'
import ReminderBanner from '../components/ReminderBanner.jsx'
import { NoticeToast } from '../components/Toast.jsx'
import { Amount, EmptyState, Skeleton } from '../components/ui.jsx'
import { computeBalances, positionFor, settleUp } from '../lib/balances.js'
import { fetchLedger, recordPayment, useAsync } from '../lib/data.js'
import { formatCents } from '../lib/money.js'
import { useAuth } from '../lib/auth.jsx'

const shortDate = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export default function Dashboard() {
  const { household, members, userId, nameOf } = useAuth()
  const { data, loading, error, reload } = useAsync(() => fetchLedger(household.id), [household.id])
  const [busyKey, setBusyKey] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')

  if (error) return <div className="alert error">{error}</div>
  if (loading && !data) return <Skeleton rows={4} height={96} />

  const net = computeBalances({
    memberIds: members.map((m) => m.user_id),
    expenses: data.expenses,
    shares: data.shares,
    payments: data.payments,
  })
  const transfers = settleUp(net)
  const { iOwe, owedToMe } = positionFor(userId, transfers)
  const myNet = net[userId] ?? 0

  async function pay(t) {
    const key = `${t.from}-${t.to}`
    setActionError('')
    setNotice('')
    setBusyKey(key)
    try {
      await recordPayment({ householdId: household.id, fromUser: t.from, toUser: t.to, amountCents: t.cents })
      setNotice(`Recorded a simulated payment of ${formatCents(t.cents)} to ${nameOf(t.to)}. No real money moved.`)
      await reload()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusyKey('')
    }
  }

  const recent = [
    ...data.expenses.map((e) => ({
      key: `e${e.id}`,
      at: e.created_at,
      who: e.paid_by,
      text: `paid ${formatCents(e.amount_cents)} for ${e.description}`,
    })),
    ...data.payments.map((p) => ({
      key: `p${p.id}`,
      at: p.created_at,
      who: p.from_user,
      text: `paid ${nameOf(p.to_user)} ${formatCents(p.amount_cents)} (Simulated)`,
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6)

  const tone = myNet > 0 ? 'pos' : myNet < 0 ? 'neg' : ''

  return (
    <div className="stack">
      <NoticeToast text={notice} />
      <NoticeToast text={actionError} tone="error" />
      <ReminderBanner />

      <div className={`card hero ${myNet > 0 ? 'owed' : myNet < 0 ? 'owe' : ''}`}>
        <div className={`hero-label ${tone}`}>{myNet > 0 ? 'You are owed' : myNet < 0 ? 'You owe' : 'You are all settled up'}</div>
        <div className={`hero-num ${tone}`}>{formatCents(Math.abs(myNet))}</div>
        {myNet === 0 && (
          <div className="who-line muted">
            <CheckIcon size={18} /> Nobody owes anybody right now.
          </div>
        )}
      </div>

      <div className="section-title">Your payments</div>
      <div className="card">
        {iOwe.length === 0 && owedToMe.length === 0 ? (
          <EmptyState icon={CheckIcon} title="Nothing to pay" hint="You have no open payments with your roommates." />
        ) : (
          <div className="list">
            {iOwe.map((t) => (
              <div key={`o${t.to}`} className="row-item">
                <Avatar userId={t.to} size={44} />
                <div className="row-main">
                  <div className="row-title">{nameOf(t.to)}</div>
                  <div className="row-sub">you owe</div>
                </div>
                <div className="row-end stack" style={{ gap: 6, alignItems: 'flex-end' }}>
                  <Amount cents={-t.cents} format={formatCents} negativeLabel="" />
                  <button type="button" className="btn small primary" disabled={busyKey === `${t.from}-${t.to}`} onClick={() => pay(t)}>
                    Pay (Simulated)
                  </button>
                </div>
              </div>
            ))}
            {owedToMe.map((t) => (
              <div key={`i${t.from}`} className="row-item">
                <Avatar userId={t.from} size={44} />
                <div className="row-main">
                  <div className="row-title">{nameOf(t.from)}</div>
                  <div className="row-sub">owes you</div>
                </div>
                <Amount cents={t.cents} format={formatCents} positiveLabel="" />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="section-title">Who pays whom</div>
      <div className="card">
        {transfers.length === 0 ? (
          <EmptyState icon={CheckIcon} title="Everyone is settled up" hint="No payments needed." />
        ) : (
          <div className="list">
            {transfers.map((t) => (
              <div key={`${t.from}-${t.to}`} className="row-item">
                <Avatar userId={t.from} size={36} />
                <ArrowRightIcon size={18} className="chev" style={{ margin: 0 }} />
                <Avatar userId={t.to} size={36} />
                <div className="row-main">
                  <div className="row-title" style={{ fontSize: 16 }}>
                    {nameOf(t.from)} pays {nameOf(t.to)}
                  </div>
                </div>
                <span className="money">{formatCents(t.cents)}</span>
              </div>
            ))}
          </div>
        )}
        <p className="muted small-text">
          <span className="badge sim">Simulated</span> The fewest payments that settle everyone. Paying here only records it. No real money moves.
        </p>
      </div>

      <div className="section-title">Everyone's balance</div>
      <div className="card">
        <div className="list">
          {members.map((m) => {
            const v = net[m.user_id] ?? 0
            return (
              <div key={m.user_id} className="row-item">
                <Avatar userId={m.user_id} size={44} />
                <div className="row-main">
                  <div className="row-title">{m.display_name}</div>
                </div>
                {v === 0 ? (
                  <span className="muted">settled up</span>
                ) : (
                  <Amount cents={v} format={formatCents} positiveLabel="is owed" negativeLabel="owes" />
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="section-title">Recent activity</div>
      <div className="card">
        {recent.length === 0 ? (
          <EmptyState title="Nothing yet" hint="Add an expense with the green + button." />
        ) : (
          <div className="list">
            {recent.map((r) => (
              <div key={r.key} className="row-item" style={{ minHeight: 56 }}>
                <Avatar userId={r.who} size={36} />
                <div className="row-main">
                  <div style={{ fontWeight: 600 }}>
                    {nameOf(r.who)} {r.text}
                  </div>
                  <div className="row-sub">{shortDate(r.at)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
