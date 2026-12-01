import { useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { billStatus, isValidISODate, todayISO } from '../lib/bills.js'
import { contributeToFund, fetchFund, removePlan, savePlan, setFundGoal, useAsync } from '../lib/data.js'
import { fundTotal, nextDueAfterContribution, progressPercent, totalsByUser } from '../lib/fund.js'
import { formatCents, parseDollarsToCents } from '../lib/money.js'
import { addDays, addMonths } from '../lib/bills.js'

export default function Fund() {
  const { household, members, userId, nameOf } = useAuth()
  const { data, loading, error, reload } = useAsync(() => fetchFund(household.id), [household.id])
  const today = todayISO()

  const [goalText, setGoalText] = useState('')
  const [goalError, setGoalError] = useState('')
  const [planAmount, setPlanAmount] = useState('')
  const [planFreq, setPlanFreq] = useState('monthly')
  const [planDue, setPlanDue] = useState(addMonths(today, 1))
  const [planError, setPlanError] = useState('')
  const [payText, setPayText] = useState('')
  const [payError, setPayError] = useState('')
  const [notice, setNotice] = useState('')

  if (error) return <div className="alert error">{error}</div>
  if (loading && !data) return <div className="muted">Loading…</div>

  const total = fundTotal(data.contributions)
  const pct = progressPercent(total, data.goalCents)
  const perUser = totalsByUser(data.contributions)
  const myPlan = data.plans.find((p) => p.user_id === userId)

  async function saveGoal(e) {
    e.preventDefault()
    setGoalError('')
    setNotice('')
    const cents = parseDollarsToCents(goalText)
    if (cents === null || cents <= 0) return setGoalError('Enter a goal above $0, like 1000.')
    if (cents > 100000000) return setGoalError('That goal is over $1,000,000. Check for a typo.')
    try {
      await setFundGoal(household.id, cents)
      setGoalText('')
      setNotice(`Goal set to ${formatCents(cents)}.`)
      reload()
    } catch (err) {
      setGoalError(err.message)
    }
  }

  async function submitPlan(e) {
    e.preventDefault()
    setPlanError('')
    setNotice('')
    const cents = parseDollarsToCents(planAmount)
    if (cents === null || cents <= 0) return setPlanError('Enter an amount above $0, like 25.')
    if (cents > 1000000) return setPlanError('That is over $10,000 per period. Check for a typo.')
    if (!isValidISODate(planDue)) return setPlanError('Pick the date of your next contribution.')
    try {
      await savePlan({ householdId: household.id, userId, amountCents: cents, frequency: planFreq, nextDue: planDue })
      setNotice(`Saved: ${formatCents(cents)} ${planFreq}, next on ${planDue}.`)
      reload()
    } catch (err) {
      setPlanError(err.message)
    }
  }

  async function dropPlan() {
    try {
      await removePlan(household.id, userId)
      setNotice('Your recurring contribution was removed.')
      reload()
    } catch (err) {
      setPlanError(err.message)
    }
  }

  async function contribute(e) {
    e.preventDefault()
    setPayError('')
    setNotice('')
    const text = payText || (myPlan ? (myPlan.amount_cents / 100).toFixed(2) : '')
    const cents = parseDollarsToCents(text)
    if (cents === null || cents <= 0) return setPayError('Enter an amount above $0, like 25.')
    if (cents > 1000000) return setPayError('That is over $10,000. Check for a typo.')
    try {
      const nextDue = myPlan ? nextDueAfterContribution(myPlan.next_due, myPlan.frequency, today) : null
      await contributeToFund({ householdId: household.id, userId, amountCents: cents, plan: myPlan, nextDue })
      setPayText('')
      setNotice(
        `Added ${formatCents(cents)} to the emergency fund (Simulated). No real money moved.` +
          (nextDue ? ` Your next contribution is due ${nextDue}.` : '')
      )
      reload()
    } catch (err) {
      setPayError(err.message)
    }
  }

  return (
    <div className="stack">
      <div className="row between wrap">
        <h1>Emergency Fund</h1>
        <span className="badge sim">Simulated: no real money moves</span>
      </div>
      {notice && <div className="alert ok">{notice}</div>}

      <div className="card stack">
        <div className="row between wrap">
          <div>
            <div className="muted">Saved so far</div>
            <div className="money" style={{ fontSize: '2.2rem' }}>{formatCents(total)}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="muted">Goal</div>
            <div className="money" style={{ fontSize: '1.6rem' }}>{data.goalCents > 0 ? formatCents(data.goalCents) : 'Not set'}</div>
          </div>
        </div>
        <div
          className="bar"
          style={{ height: '1.1rem' }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progress toward the fund goal"
        >
          <div className="bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="muted">
          {data.goalCents > 0
            ? `${pct}% of the goal${total >= data.goalCents ? '. Goal reached!' : `. ${formatCents(data.goalCents - total)} to go.`}`
            : 'Set a goal so the household can see its progress.'}
        </div>
        <form className="row wrap" onSubmit={saveGoal}>
          <label>
            {data.goalCents > 0 ? 'Change the goal' : 'Set a goal'}
            <input value={goalText} onChange={(e) => setGoalText(e.target.value)} inputMode="decimal" placeholder="1000.00" style={{ width: '9rem' }} />
          </label>
          <button className="btn" type="submit" style={{ alignSelf: 'flex-end' }}>
            Save goal
          </button>
        </form>
        {goalError && <div className="alert error">{goalError}</div>}
      </div>

      <div className="grid2">
        <form className="card stack" onSubmit={submitPlan}>
          <h2>Your recurring contribution</h2>
          {myPlan ? (
            <div className="muted">
              Now: {formatCents(myPlan.amount_cents)} {myPlan.frequency}, next on {myPlan.next_due} (
              {billStatus(myPlan.next_due, today).label.toLowerCase()})
            </div>
          ) : (
            <div className="muted">You have no recurring contribution yet.</div>
          )}
          <div className="grid2">
            <label>
              Amount (USD)
              <input value={planAmount} onChange={(e) => setPlanAmount(e.target.value)} inputMode="decimal" placeholder="25.00" />
            </label>
            <label>
              How often
              <select
                value={planFreq}
                onChange={(e) => {
                  setPlanFreq(e.target.value)
                  setPlanDue(e.target.value === 'weekly' ? addDays(today, 7) : addMonths(today, 1))
                }}
              >
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
              </select>
            </label>
            <label>
              Next contribution
              <input type="date" value={planDue} onChange={(e) => setPlanDue(e.target.value)} />
            </label>
          </div>
          {planError && <div className="alert error">{planError}</div>}
          <div className="row wrap">
            <button className="btn primary" type="submit">
              {myPlan ? 'Update plan' : 'Save plan'}
            </button>
            {myPlan && (
              <button className="btn danger" type="button" onClick={dropPlan}>
                Remove plan
              </button>
            )}
          </div>
        </form>

        <form className="card stack" onSubmit={contribute}>
          <h2>Contribute now</h2>
          <p className="muted">
            {myPlan
              ? 'This counts as your contribution for this period, and your next due date moves forward.'
              : 'A one-time contribution. Set a recurring plan to get reminders.'}
          </p>
          <label>
            Amount (USD)
            <input
              value={payText}
              onChange={(e) => setPayText(e.target.value)}
              inputMode="decimal"
              placeholder={myPlan ? (myPlan.amount_cents / 100).toFixed(2) : '25.00'}
            />
          </label>
          {payError && <div className="alert error">{payError}</div>}
          <div>
            <button className="btn primary" type="submit">
              Contribute now (Simulated)
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <h2>Everyone's contributions</h2>
        <table>
          <thead>
            <tr>
              <th>Roommate</th>
              <th>Plan</th>
              <th>Next due</th>
              <th className="num">Contributed</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const plan = data.plans.find((p) => p.user_id === m.user_id)
              const status = plan ? billStatus(plan.next_due, today) : null
              return (
                <tr key={m.user_id}>
                  <td>{m.display_name}</td>
                  <td>{plan ? `${formatCents(plan.amount_cents)} ${plan.frequency}` : 'No plan'}</td>
                  <td>
                    {plan ? (
                      <>
                        {plan.next_due}{' '}
                        <span className={`badge ${status.state === 'overdue' ? 'late' : status.state === 'due-soon' ? 'soon' : ''}`}>
                          {status.label}
                        </span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="num money">{formatCents(perUser[m.user_id] ?? 0)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Recent contributions</h2>
        {data.contributions.length === 0 ? (
          <div className="empty">No contributions yet.</div>
        ) : (
          <table>
            <tbody>
              {data.contributions.slice(0, 8).map((c) => (
                <tr key={c.id}>
                  <td>{nameOf(c.user_id)}</td>
                  <td>{new Date(c.created_at).toLocaleDateString()}</td>
                  <td className="num money pos">+{formatCents(c.amount_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
