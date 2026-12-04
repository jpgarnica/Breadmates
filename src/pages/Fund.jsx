import { useEffect, useState } from 'react'
import ConfirmSheet from '../components/ConfirmSheet.jsx'
import Sheet from '../components/Sheet.jsx'
import Scroll from '../components/Scroll.jsx'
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

function FundInner() {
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
  const [sheet, setSheet] = useState(null) // 'contribute' | 'goal' | 'plan'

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
      setSheet(null)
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
      setSheet(null)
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
      setSheet(null)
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
      setSheet(null)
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
      setSheet(null)
      reload()
    } catch (err) {
      setPayError(err.message)
    }
  }

  const RADIUS = 66
  const CIRC = 2 * Math.PI * RADIUS
  const myStatus = myPlan ? billStatus(myPlan.next_due, today) : null

  return (
    <div className="stack tight">
      <NoticeToast text={notice} />
      <ConfirmSheet
        target={confirm}
        title={confirm === 'goal' ? 'Delete the goal?' : 'Delete your plan?'}
        body={confirm === 'goal' ? 'The savings goal will be cleared. Contributions stay.' : 'Your recurring contribution will be removed. Past contributions stay.'}
        onConfirm={() => (confirm === 'goal' ? dropGoal() : dropPlan())}
        onCancel={() => setConfirm(null)}
      />
      <h1 className="page-title">Emergency fund</h1>

      <div className="card compact fund-hero">
        <div className="ring small" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress toward the fund goal">
          <svg width="150" height="150" viewBox="0 0 160 160" aria-hidden="true">
            <circle cx="80" cy="80" r={RADIUS} fill="none" stroke="#e8ebee" strokeWidth="16" />
            <circle cx="80" cy="80" r={RADIUS} fill="none" stroke="var(--green-500)" strokeWidth="16" strokeLinecap="round" strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - pct / 100)} transform="rotate(-90 80 80)" />
          </svg>
          <div className="ring-center">
            <span className="ring-pct">{pct}%</span>
          </div>
        </div>
        <div className="fund-side">
          <div className="hero-num" style={{ fontSize: 32 }}>{formatCents(total)}</div>
          <div className="muted small-text">
            saved{data.goalCents > 0 ? ` of ${formatCents(data.goalCents)}` : ''}
            {data.goalCents > 0 && (total >= data.goalCents ? '. Goal reached!' : `. ${formatCents(data.goalCents - total)} to go.`)}
            {data.goalCents === 0 && '. Set a goal to track progress.'}
          </div>
          <button type="button" className="link-quiet" onClick={() => setSheet('goal')}>
            {data.goalCents > 0 ? 'Change the goal' : 'Set a goal'}
          </button>
        </div>
      </div>

      <div className="fund-actions">
        <button type="button" className="btn primary big" onClick={() => setSheet('contribute')}>
          Contribute now
        </button>
        <button type="button" className="btn big" onClick={() => setSheet('plan')}>
          {myPlan ? 'Edit my plan' : 'Set up a plan'}
        </button>
      </div>
      {myPlan && (
        <div className="muted small-text">
          Your plan: {formatCents(myPlan.amount_cents)} {myPlan.frequency}, next on {friendlyDate(myPlan.next_due)} ({myStatus.label.toLowerCase()})
        </div>
      )}

      <div className="section-title">Everyone</div>
      <div className="card compact">
        <div className="list">
          {members.map((m) => {
            const plan = data.plans.find((p) => p.user_id === m.user_id)
            const status = plan ? billStatus(plan.next_due, today) : null
            return (
              <div key={m.user_id} className="row-item slim">
                <Avatar userId={m.user_id} size={36} />
                <div className="row-main">
                  <div className="row-title">{m.display_name}</div>
                  <div className="row-sub">
                    {plan ? `${formatCents(plan.amount_cents)} ${plan.frequency} · next ${friendlyDate(plan.next_due)}` : 'No plan yet'}
                    {status && status.state !== 'upcoming' && <span className={`neg`}> · {status.label}</span>}
                  </div>
                </div>
                <span className="money">{formatCents(perUser[m.user_id] ?? 0)}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="section-title">Recent</div>
      <div className="card compact">
        {data.contributions.length === 0 ? (
          <EmptyState icon={PiggyIcon} title="No contributions yet" hint="Be the first to chip in." />
        ) : (
          <div className="list">
            {data.contributions.slice(0, 2).map((c) => (
              <div key={c.id} className="row-item slim">
                <Avatar userId={c.user_id} size={32} />
                <div className="row-main">
                  <div className="row-title" style={{ fontSize: 16 }}>{nameOf(c.user_id)}</div>
                  <div className="row-sub">{friendlyDate(c.created_at)}</div>
                </div>
                <span className="money pos">+{formatCents(c.amount_cents)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Sheet open={sheet === 'goal'} onClose={() => setSheet(null)} label="Savings goal">
        <form className="stack" onSubmit={saveGoal}>
          <h2 className="sheet-title">Savings goal</h2>
          <label>
            {data.goalCents > 0 ? 'Change the goal' : 'Set a goal'}
            <input value={goalText} onChange={(e) => setGoalText(e.target.value)} inputMode="decimal" placeholder="1000.00" />
          </label>
          {goalError && <div className="alert error">{goalError}</div>}
          <button className="btn primary big" type="submit">
            Save goal
          </button>
          {data.goalCents > 0 && (
            <button className="btn ghost danger" type="button" onClick={() => setConfirm('goal')}>
              Delete goal
            </button>
          )}
        </form>
      </Sheet>

      <Sheet open={sheet === 'contribute'} onClose={() => setSheet(null)} label="Contribute now">
        <form className="stack" onSubmit={contribute}>
          <h2 className="sheet-title">Contribute now</h2>
          <p className="muted">
            {myPlan ? 'This counts as your contribution for this period, and your next due date moves forward.' : 'A one-time contribution. Set up a plan to get reminders.'}
          </p>
          <label>
            Amount (USD)
            <input value={payText} onChange={(e) => setPayText(e.target.value)} inputMode="decimal" placeholder={myPlan ? (myPlan.amount_cents / 100).toFixed(2) : '25.00'} />
          </label>
          {payError && <div className="alert error">{payError}</div>}
          <button className="btn primary big" type="submit">
            Contribute now
          </button>
        </form>
      </Sheet>

      <Sheet open={sheet === 'plan'} onClose={() => setSheet(null)} label="Recurring contribution" tall>
        <form className="stack" onSubmit={submitPlan}>
          <h2 className="sheet-title">Your recurring contribution</h2>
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
              Delete plan
            </button>
          )}
        </form>
      </Sheet>
    </div>
  )
}

export default function Fund() {
  return (
    <Scroll className="legacy">
      <FundInner />
    </Scroll>
  )
}
