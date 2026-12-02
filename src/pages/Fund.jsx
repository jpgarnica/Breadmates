import { useEffect, useState } from 'react'
import ConfirmSheet from '../components/ConfirmSheet.jsx'
import Avatar from '../components/Avatar.jsx'
import { PiggyIcon } from '../components/icons.jsx'
import { NoticeToast } from '../components/Toast.jsx'
import { EmptyState, Skeleton } from '../components/ui.jsx'
import { useAuth } from '../lib/auth.jsx'
import { billStatus, isValidISODate, todayISO } from '../lib/bills.js'
import { contributeToFund, fetchFund, removePlan, savePlan, setFundGoal, useAsync } from '../lib/data.js'
import { fundTotal, nextDueAfterContribution, progressPercent, totalsByUser } from '../lib/fund.js'
import { friendlyDate } from '../lib/dates.js'
import { formatCents, parseDollarsToCents } from '../lib/money.js'
import { addDays, addMonths } from '../lib/bills.js'

export default function Fund() {
  const { household, members, userId, nameOf } = useAuth()
  const { data, loading, error, reload } = useAsync(() => fetchFund(household.id), [household.id])
  const today = todayISO()

  const [goalText, setGoalText] = useState('')
  const [goalError, setGoalError] = useState('')
  const [confirm, setConfirm] = useState(null) // 'plan' | 'goal' while waiting for a delete confirmation
  const [planAmount, setPlanAmount] = useState('')
  const [planFreq, setPlanFreq] = useState('monthly')
  const [planDue, setPlanDue] = useState(addMonths(today, 1))
  const [planError, setPlanError] = useState('')
  const [payText, setPayText] = useState('')
  const [payError, setPayError] = useState('')
  const [notice, setNotice] = useState('')

  // If you already have a plan, the form shows it (amount, how often, next date) instead of the defaults.
  const planRow = data?.plans.find((p) => p.user_id === userId)
  const planSig = planRow ? `${planRow.amount_cents}|${planRow.frequency}|${planRow.next_due}` : ''
  useEffect(() => {
    if (!planRow) return
    setPlanAmount((planRow.amount_cents / 100).toFixed(2))
    setPlanFreq(planRow.frequency)
    setPlanDue(planRow.next_due)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planSig])

  if (error) return <div className="alert error">{error}</div>
  if (loading && !data) return <Skeleton rows={3} height={150} />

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
      setNotice(`Saved: ${formatCents(cents)} ${planFreq}, next on ${friendlyDate(planDue)}.`)
      reload()
    } catch (err) {
      setPlanError(err.message)
    }
  }

  async function dropGoal() {
    setConfirm(null)
    try {
      await setFundGoal(household.id, 0)
      setNotice('The goal was removed.')
      reload()
    } catch (err) {
      setGoalError(err.message)
    }
  }

  async function dropPlan() {
    setConfirm(null)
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
        `Added ${formatCents(cents)} to the emergency fund.` +
          (nextDue ? ` Your next contribution is due ${friendlyDate(nextDue)}.` : '')
      )
      reload()
    } catch (err) {
      setPayError(err.message)
    }
  }

  const RADIUS = 88
  const CIRC = 2 * Math.PI * RADIUS

  return (
    <div className="stack">
      <NoticeToast text={notice} />
      <ConfirmSheet
        target={confirm}
        title={confirm === 'goal' ? 'Delete the goal?' : 'Delete your plan?'}
        body={confirm === 'goal' ? 'The savings goal will be cleared. Contributions stay.' : 'Your recurring contribution will be removed. Past contributions stay.'}
        onConfirm={() => (confirm === 'goal' ? dropGoal() : dropPlan())}
        onCancel={() => setConfirm(null)}
      />
      <div className="page-head">
        <h1>Emergency Fund</h1>
      </div>

      <div className="card ring-card">
        <div className="ring" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress toward the fund goal">
          <svg width="200" height="200" viewBox="0 0 200 200" aria-hidden="true">
            <circle cx="100" cy="100" r={RADIUS} fill="none" stroke="#e8ebee" strokeWidth="18" />
            <circle
              cx="100"
              cy="100"
              r={RADIUS}
              fill="none"
              stroke="var(--green-500)"
              strokeWidth="18"
              strokeLinecap="round"
              strokeDasharray={CIRC}
              strokeDashoffset={CIRC * (1 - pct / 100)}
            />
          </svg>
          <div className="ring-center">
            <span className="ring-pct">{pct}%</span>
            <span className="muted small-text">of the goal</span>
          </div>
        </div>
        <div>
          <div className="hero-num" style={{ fontSize: 40 }}>{formatCents(total)}</div>
          <div className="muted">
            saved{data.goalCents > 0 ? ` of ${formatCents(data.goalCents)}` : ''}
            {data.goalCents > 0 && (total >= data.goalCents ? '. Goal reached!' : `. ${formatCents(data.goalCents - total)} to go.`)}
          </div>
          {data.goalCents === 0 && <div className="muted">Set a goal so the house can see its progress.</div>}
        </div>
        <form className="stack" style={{ width: '100%' }} onSubmit={saveGoal}>
          <label style={{ textAlign: 'left' }}>
            {data.goalCents > 0 ? 'Change the goal' : 'Set a goal'}
            <input value={goalText} onChange={(e) => setGoalText(e.target.value)} inputMode="decimal" placeholder="1000.00" />
          </label>
          <button className="btn" type="submit">
            Save goal
          </button>
          {data.goalCents > 0 && (
            <button className="btn ghost danger" type="button" onClick={() => setConfirm('goal')}>
              Delete goal
            </button>
          )}
        </form>
        {goalError && <div className="alert error" style={{ width: '100%' }}>{goalError}</div>}
      </div>

      <div className="section-title">Contribute now</div>
      <form className="card stack" onSubmit={contribute}>
        <p className="muted">
          {myPlan
            ? 'This counts as your contribution for this period, and your next due date moves forward.'
            : 'A one-time contribution. Set a recurring plan below to get reminders.'}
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
        <button className="btn primary big" type="submit">
          Contribute now
        </button>
      </form>

      <div className="section-title">Your recurring contribution</div>
      <form className="card stack" onSubmit={submitPlan}>
        {myPlan ? (
          <div className="alert ok">
            Now: {formatCents(myPlan.amount_cents)} {myPlan.frequency}, next on {friendlyDate(myPlan.next_due)} (
            {billStatus(myPlan.next_due, today).label.toLowerCase()})
          </div>
        ) : (
          <p className="muted">You have no recurring contribution yet.</p>
        )}
        <label>
          Amount (USD)
          <input value={planAmount} onChange={(e) => setPlanAmount(e.target.value)} inputMode="decimal" placeholder="25.00" />
        </label>
        <div className="two-col">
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
        <button className="btn primary big" type="submit">
          {myPlan ? 'Update plan' : 'Save plan'}
        </button>
        {myPlan && (
          <button className="btn ghost danger" type="button" onClick={() => setConfirm('plan')}>
            Remove plan
          </button>
        )}
      </form>

      <div className="section-title">Everyone's contributions</div>
      <div className="card">
        <div className="list">
          {members.map((m) => {
            const plan = data.plans.find((p) => p.user_id === m.user_id)
            const status = plan ? billStatus(plan.next_due, today) : null
            return (
              <div key={m.user_id} className="row-item">
                <Avatar userId={m.user_id} size={44} />
                <div className="row-main">
                  <div className="row-title">{m.display_name}</div>
                  <div className="row-sub">
                    {plan ? `${formatCents(plan.amount_cents)} ${plan.frequency} · next ${friendlyDate(plan.next_due)}` : 'No plan yet'}
                  </div>
                  {status && (
                    <span className={`badge ${status.state === 'overdue' ? 'late' : status.state === 'due-soon' ? 'soon' : ''}`} style={{ marginTop: 4 }}>
                      {status.label}
                    </span>
                  )}
                </div>
                <span className="money">{formatCents(perUser[m.user_id] ?? 0)}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="section-title">Recent contributions</div>
      <div className="card">
        {data.contributions.length === 0 ? (
          <EmptyState icon={PiggyIcon} title="No contributions yet" hint="Be the first to chip in." />
        ) : (
          <div className="list">
            {data.contributions.slice(0, 8).map((c) => (
              <div key={c.id} className="row-item" style={{ minHeight: 56 }}>
                <Avatar userId={c.user_id} size={36} />
                <div className="row-main">
                  <div style={{ fontWeight: 600 }}>{nameOf(c.user_id)}</div>
                  <div className="row-sub">{friendlyDate(c.created_at)}</div>
                </div>
                <span className="money pos">+{formatCents(c.amount_cents)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
