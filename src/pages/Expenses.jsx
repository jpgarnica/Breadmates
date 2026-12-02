import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import ExpenseForm from '../components/ExpenseForm.jsx'
import { parseExpenseText } from '../lib/api.js'
import { SOURCE_LABELS } from '../lib/categories.js'
import { addExpense, fetchLedger, useAsync } from '../lib/data.js'
import { formatCents } from '../lib/money.js'
import { useAuth } from '../lib/auth.jsx'

import { ROOMMATES } from '../lib/roommates.js'

const EXAMPLE = `I paid $63 at Kroger, split between me, ${ROOMMATES[1]}, and ${ROOMMATES[2]}.`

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
      <div className="row between">
        <h1>Expenses</h1>
        {!adding && (
          <button className="btn primary" onClick={() => setAdding(true)}>
            Add expense
          </button>
        )}
      </div>

      {notice && <div className="alert ok">{notice}</div>}

      <div className="card stack">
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
          <button className="btn primary" onClick={readText} disabled={nlBusy}>
            {nlBusy ? 'Reading…' : 'Read it'}
          </button>
          <button className="btn small" onClick={() => setNlText(EXAMPLE)} disabled={nlBusy}>
            Use example
          </button>
        </div>
        {nlError && <div className="alert error">{nlError}</div>}

        {preview && (
          <div className="stack">
            <div className="row wrap">
              <strong>Check and confirm</strong>
              {preview.source === 'ai' ? (
                <span className="badge ai">AI</span>
              ) : (
                <span className="badge">Basic parser: AI unavailable</span>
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
      {loading && !data && <div className="muted">Loading expenses…</div>}

      {data && (
        <div className="card">
          {data.expenses.length === 0 ? (
            <div className="empty">No expenses yet. Add the first one above.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>What</th>
                  <th>Paid by</th>
                  <th>Split between</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.expenses.map((e) => {
                  const label = SOURCE_LABELS[e.source]
                  const people = [...new Set(sharesFor(e.id).map((s) => nameOf(s.user_id)))]
                  return (
                    <tr key={e.id}>
                      <td>{new Date(e.created_at).toLocaleDateString()}</td>
                      <td>
                        {e.description} <span className="badge">{e.category}</span>{' '}
                        {label && <span className="badge ai">{label}</span>}
                      </td>
                      <td>{nameOf(e.paid_by)}</td>
                      <td>{people.join(', ')}</td>
                      <td className="num money">{formatCents(e.amount_cents)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
