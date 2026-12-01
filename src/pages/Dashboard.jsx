import { useState } from 'react'
import ReminderBanner from '../components/ReminderBanner.jsx'
import { computeBalances, positionFor, settleUp } from '../lib/balances.js'
import { fetchLedger, recordPayment, useAsync } from '../lib/data.js'
import { formatCents } from '../lib/money.js'
import { useAuth } from '../lib/auth.jsx'

export default function Dashboard() {
  const { household, members, userId, nameOf } = useAuth()
  const { data, loading, error, reload } = useAsync(() => fetchLedger(household.id), [household.id])
  const [busyKey, setBusyKey] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')

  if (error) return <div className="alert error">{error}</div>
  if (loading && !data) return <div className="muted">Loading…</div>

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
      text: `${nameOf(e.paid_by)} paid ${formatCents(e.amount_cents)} for ${e.description}`,
    })),
    ...data.payments.map((p) => ({
      key: `p${p.id}`,
      at: p.created_at,
      text: `${nameOf(p.from_user)} paid ${nameOf(p.to_user)} ${formatCents(p.amount_cents)} (Simulated)`,
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6)

  return (
    <div className="stack">
      <h1>Dashboard</h1>
      <ReminderBanner />

      {notice && <div className="alert ok">{notice}</div>}
      {actionError && <div className="alert error">{actionError}</div>}

      <div className="card">
        <div className="muted">Your balance</div>
        {myNet === 0 ? (
          <div style={{ fontSize: '2rem', fontWeight: 800 }}>You are all settled up</div>
        ) : (
          <div style={{ fontSize: '2.2rem', fontWeight: 800 }} className={myNet > 0 ? 'pos' : 'neg'}>
            {myNet > 0 ? `You are owed ${formatCents(myNet)}` : `You owe ${formatCents(-myNet)}`}
          </div>
        )}
      </div>

      <div className="grid2">
        <div className="card">
          <h2>You owe</h2>
          {iOwe.length === 0 ? (
            <div className="muted">Nobody. Nice.</div>
          ) : (
            <table>
              <tbody>
                {iOwe.map((t) => (
                  <tr key={t.to}>
                    <td>{nameOf(t.to)}</td>
                    <td className="num money neg">{formatCents(t.cents)}</td>
                    <td className="num">
                      <button className="btn small" disabled={busyKey === `${t.from}-${t.to}`} onClick={() => pay(t)}>
                        Pay (Simulated)
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="card">
          <h2>Owed to you</h2>
          {owedToMe.length === 0 ? (
            <div className="muted">Nobody owes you right now.</div>
          ) : (
            <table>
              <tbody>
                {owedToMe.map((t) => (
                  <tr key={t.from}>
                    <td>{nameOf(t.from)}</td>
                    <td className="num money pos">{formatCents(t.cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <h2>Everyone's balance</h2>
          <table>
            <tbody>
              {members.map((m) => {
                const v = net[m.user_id] ?? 0
                return (
                  <tr key={m.user_id}>
                    <td>{m.display_name}</td>
                    <td className={`num money ${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}`}>
                      {v > 0 ? `+${formatCents(v)}` : formatCents(v)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>Fewest payments to settle everyone</h2>
          {transfers.length === 0 ? (
            <div className="muted">Everyone is settled up.</div>
          ) : (
            <table>
              <tbody>
                {transfers.map((t) => (
                  <tr key={`${t.from}-${t.to}`}>
                    <td>
                      {nameOf(t.from)} pays {nameOf(t.to)}
                    </td>
                    <td className="num money">{formatCents(t.cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="muted">
            <span className="badge sim">Simulated</span> Paying here only records the payment. No real money moves.
          </p>
        </div>
      </div>

      <div className="card">
        <h2>Recent activity</h2>
        {recent.length === 0 ? (
          <div className="empty">Nothing yet.</div>
        ) : (
          <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {recent.map((r) => (
              <li key={r.key}>{r.text}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
