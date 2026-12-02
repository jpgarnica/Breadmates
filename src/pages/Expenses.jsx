import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import ExpenseForm from '../components/ExpenseForm.jsx'
import { ListIcon, SparkleIcon } from '../components/icons.jsx'
import { NoticeToast } from '../components/Toast.jsx'
import { AvatarStack, CategoryIcon, EmptyState, Skeleton } from '../components/ui.jsx'
import { parseExpenseText } from '../lib/api.js'
import { SOURCE_LABELS } from '../lib/categories.js'
import { addExpense, fetchLedger, useAsync } from '../lib/data.js'
import { formatCents } from '../lib/money.js'
import { useAuth } from '../lib/auth.jsx'
import { ROOMMATES } from '../lib/roommates.js'

const EXAMPLE = `I paid $63 at Kroger, split between me, ${ROOMMATES[1]}, and ${ROOMMATES[2]}.`
const shortDate = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export default function Expenses() {
  const { household, members, userId, nameOf } = useAuth()
  const { data, loading, error, reload } = useAsync(() => fetchLedger(household.id), [household.id])
  const [adding, setAdding] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const textRef = useRef(null)
  const formCardRef = useRef(null)

  // The "+" sheet can open this page ready to type, or with the manual form open.
  useEffect(() => {
    const open = location.state?.open
    if (!open) return
    if (open === 'manual') setAdding(true)
    navigate(location.pathname, { replace: true, state: null })
    setTimeout(() => {
      if (open === 'type') textRef.current?.focus()
      else formCardRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    }, 60)
  }, [location, navigate])
  const [notice, setNotice] = useState('')

  // Natural-language entry
  const [nlText, setNlText] = useState('')
  const [nlBusy, setNlBusy] = useState(false)
  const [nlError, setNlError] = useState('')
  const [preview, setPreview] = useState(null) // { source, parsed, key }

  async function save(payload, source = 'manual') {
    await addExpense({ householdId: household.id, userId, source, ...payload })
    setAdding(false)
    setPreview(null)
    setNlText('')
    setNotice(`Saved "${payload.description}" for ${formatCents(payload.amountCents)}.`)
    reload()
  }

  async function readText() {
    setNlError('')
    setNotice('')
    setPreview(null)
    const text = nlText.trim()
    if (!text) return setNlError('Type what you paid for first, like: ' + EXAMPLE)
    setNlBusy(true)
    try {
      const result = await parseExpenseText(text, members, userId)
      setPreview({ ...result, key: Date.now() })
    } catch (err) {
      setNlError(err.message)
    } finally {
      setNlBusy(false)
    }
  }

  const sharesFor = (expenseId) => (data?.shares ?? []).filter((s) => s.expense_id === expenseId)
  const p = preview?.parsed

  return (
    <div className="stack">
      <NoticeToast text={notice} />
      <div className="page-head">
        <h1>Expenses</h1>
        {!adding && (
          <button type="button" className="btn small primary" onClick={() => setAdding(true)}>
            Add expense
          </button>
        )}
      </div>

      <div className="card nl-box">
        <h2>Type it the way you would text it</h2>
        <textarea
          ref={textRef}
          value={nlText}
          onChange={(e) => setNlText(e.target.value)}
          maxLength={500}
          placeholder={EXAMPLE}
          aria-label="Describe the expense"
        />
        <div className="row wrap">
          <button type="button" className="btn primary" onClick={readText} disabled={nlBusy}>
            <SparkleIcon size={20} />
            {nlBusy ? 'Reading…' : 'Read it'}
          </button>
          <button type="button" className="btn ghost small" onClick={() => setNlText(EXAMPLE)} disabled={nlBusy}>
            Use example
          </button>
        </div>
        {nlError && <div className="alert error">{nlError}</div>}

        {preview && (
          <div className="stack">
            <div className="row wrap">
              <strong>Check and confirm</strong>
              {preview.source === 'ai' ? (
                <span className="badge ai">
                  <SparkleIcon size={14} /> AI
                </span>
              ) : (
                <span className="badge">
                  <SparkleIcon size={14} /> Basic parser: AI unavailable
                </span>
              )}
            </div>
            {!p.amountCents && (
              <div className="alert warn">
                {p.amountCents === 0
                  ? 'The amount is $0, so there is nothing to split. Enter the real amount below.'
                  : 'I could not find an amount. Fill it in below, then save.'}
              </div>
            )}
            {p.unknownNames?.length > 0 && (
              <div className="alert warn">
                {p.unknownNames.join(', ')} {p.unknownNames.length === 1 ? 'is' : 'are'} not in this household, so{' '}
                {p.unknownNames.length === 1 ? 'they were' : 'they were'} left out of the split.
              </div>
            )}
            {p.note && <div className="muted">{p.note}</div>}
            <ExpenseForm
              key={preview.key}
              members={members}
              meId={userId}
              initial={{
                description: p.description,
                amountText: p.amountCents ? (p.amountCents / 100).toFixed(2) : '',
                paidBy: p.paidBy,
                category: p.category,
                participantIds: p.participantIds,
              }}
              submitLabel="Confirm and save"
              onSave={(payload) => save(payload, preview.source === 'ai' ? 'nl-ai' : 'nl-basic')}
              onCancel={() => setPreview(null)}
            />
          </div>
        )}
      </div>

      {adding && (
        <div className="card" ref={formCardRef}>
          <h2>New expense</h2>
          <ExpenseForm members={members} meId={userId} onSave={(payload) => save(payload)} onCancel={() => setAdding(false)} />
        </div>
      )}

      {error && <div className="alert error">{error}</div>}
      {loading && !data && <Skeleton rows={4} height={72} />}

      {data && (
        <div className="card">
          {data.expenses.length === 0 ? (
            <EmptyState icon={ListIcon} title="No expenses yet" hint="Tap the green + to add the first one." />
          ) : (
            <div className="list">
              {data.expenses.map((e) => {
                const label = SOURCE_LABELS[e.source]
                const people = [...new Set(sharesFor(e.id).map((s) => nameOf(s.user_id)))]
                return (
                  <div key={e.id} className="row-item expense-row">
                    <CategoryIcon category={e.category} />
                    <div className="row-main">
                      <div className="row-title">{e.description}</div>
                      <div className="row-sub">
                        {nameOf(e.paid_by)} paid · {shortDate(e.created_at)} · {e.category}
                      </div>
                      {label && (
                        <span className="badge ai" style={{ marginTop: 4 }}>
                          {label}
                        </span>
                      )}
                    </div>
                    <div className="row-end">
                      <span className="expense-amount">{formatCents(e.amount_cents)}</span>
                      <AvatarStack names={people} size={26} max={3} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
