import { useEffect, useState } from 'react'
import { suggestDispute } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { deleteExpense, submitDispute } from '../lib/data.js'
import { friendlyDate } from '../lib/dates.js'
import { DISPUTE_REASONS, reasonLabel, ruleDisputeSuggestion } from '../lib/dispute.js'
import { myPositionOnExpense, sharesByPerson } from '../lib/expenseView.js'
import { formatCents } from '../lib/money.js'
import Avatar from './Avatar.jsx'
import { ConfirmBody } from './ConfirmSheet.jsx'
import { CheckIcon, ChevronIcon, DollarIcon, FlagIcon, SparkleIcon, SplitIcon, UserMinusIcon } from './icons.jsx'
import Sheet from './Sheet.jsx'
import { useToast } from './Toast.jsx'
import { CategoryIcon } from './ui.jsx'

const REASON_ICONS = { not_mine: UserMinusIcon, wrong_amount: DollarIcon, share_off: SplitIcon, already_paid: CheckIcon }

// Tap an expense to see it: title, total, who paid, date and each person's share. "Dispute" opens a small options menu.
export default function ExpenseDetail({ expense, shares, disputes = [], onClose }) {
  const { userId, nameOf } = useAuth()
  const [view, setView] = useState('detail') // 'detail' | 'menu' | 'form' | 'delete'
  const [deleting, setDeleting] = useState(false)
  const toast = useToast()
  const [reason, setReason] = useState('')
  useEffect(() => {
    setView('detail')
    setReason('')
  }, [expense?.id])

  const e = expense
  const position = e ? myPositionOnExpense(e, shares, userId) : { kind: 'none', cents: 0 }
  const people = e ? sharesByPerson(e.id, shares) : []
  const disputed = e ? disputes.some((d) => d.expense_id === e.id && d.status === 'open') : false

  return (
    <Sheet open={Boolean(e)} onClose={onClose} label={e ? `Expense: ${e.description}` : 'Expense'} tall={view === 'form'}>
      {e && view === 'detail' && (
        <div className="stack detail">
          <div className="row">
            <CategoryIcon category={e.category} size={48} />
            <div className="row-main">
              <h2 className="detail-title">{e.description}</h2>
              <div className="row-sub">
                {nameOf(e.paid_by)} paid · {friendlyDate(e.created_at)}
              </div>
            </div>
            {disputed && <span className="badge soon">Disputed</span>}
          </div>
          <div className="detail-total">{formatCents(e.amount_cents)}</div>
          <div className="list">
            {people.map((p) => (
              <div key={p.userId} className="row-item" style={{ minHeight: 52 }}>
                <Avatar userId={p.userId} size={36} />
                <div className="row-main">
                  <div className="row-title" style={{ fontSize: 16 }}>
                    {p.userId === userId ? 'You' : nameOf(p.userId)}
                  </div>
                </div>
                <span className="money">{formatCents(p.cents)}</span>
              </div>
            ))}
          </div>
          {position.kind !== 'none' && (
            <div className={`muted small-text position ${position.kind}`}>
              {position.kind === 'owe' ? `You owe ${formatCents(position.cents)}` : `You're owed ${formatCents(position.cents)}`}
            </div>
          )}
          <div className="row between">
            <button type="button" className="link-quiet dispute-link" onClick={() => setView('menu')}>
              <FlagIcon size={16} /> {disputed ? 'Dispute again' : 'Dispute'}
            </button>
            {(e.created_by === userId || e.paid_by === userId) && (
              <button type="button" className="link-quiet" onClick={() => setView('delete')}>
                Delete expense
              </button>
            )}
          </div>
        </div>
      )}

      {e && view === 'menu' && (
        <div className="stack">
          <h2 className="sheet-title">What is wrong?</h2>
          <div className="options-menu" role="menu">
            {DISPUTE_REASONS.map((r) => {
              const Icon = REASON_ICONS[r.key]
              return (
                <button
                  key={r.key}
                  type="button"
                  role="menuitem"
                  className="options-item"
                  onClick={() => {
                    setReason(r.key)
                    setView('form')
                  }}
                >
                  <span className="options-icon">
                    <Icon size={22} />
                  </span>
                  <span className="options-label">{r.label}</span>
                  <ChevronIcon className="chev" size={18} />
                </button>
              )
            })}
          </div>
          <button type="button" className="btn ghost" onClick={() => setView('detail')}>
            Back
          </button>
        </div>
      )}

      {e && view === 'delete' && (
        <ConfirmBody
          title="Delete this expense?"
          body={`"${e.description}" (${formatCents(e.amount_cents)}) and everyone's shares will be removed.`}
          busy={deleting}
          onCancel={() => setView('detail')}
          onConfirm={async () => {
            setDeleting(true)
            try {
              await deleteExpense(e.id)
              toast.show(`Deleted "${e.description}".`)
              onClose()
            } catch (err) {
              toast.show(err.message, 'error')
            } finally {
              setDeleting(false)
            }
          }}
        />
      )}

      {e && view === 'form' && <DisputeForm expense={e} shares={shares} reason={reason} onBack={() => setView('menu')} onDone={onClose} />}
    </Sheet>
  )
}

function DisputeForm({ expense, shares, reason, onBack, onDone }) {
  const { userId, nameOf } = useAuth()
  const toast = useToast()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null) // { source, suggestion }
  const [error, setError] = useState('')

  const mine = shares.filter((s) => s.expense_id === expense.id)
  const fallback = ruleDisputeSuggestion({ reason, expense, shares: mine, userId, nameOf })

  async function getSuggestion() {
    setBusy(true)
    setError('')
    try {
      setResult(await suggestDispute({ expenseId: expense.id, reason, note: note.trim() }, fallback))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function submit() {
    setBusy(true)
    setError('')
    try {
      await submitDispute({ expenseId: expense.id, userId, reason, note: note.trim(), suggestion: result?.suggestion })
      toast.show(`Dispute sent for "${expense.description}".`)
      onDone()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <h2 className="sheet-title">{reasonLabel(reason)}</h2>
      <label>
        Add a short note (optional)
        <textarea value={note} onChange={(e) => { setNote(e.target.value); setResult(null) }} maxLength={200} rows={3} placeholder="For example: I was not at that dinner." />
      </label>
      {!result && (
        <button type="button" className="btn primary" onClick={getSuggestion} disabled={busy}>
          <SparkleIcon size={20} /> {busy ? 'Thinking…' : 'Get a fair suggestion'}
        </button>
      )}
      {result && (
        <div className="suggestion-box">
          <div className="row wrap">
            <strong>Suggestion</strong>
            {result.source === 'ai' ? (
              <span className="badge ai">
                <SparkleIcon size={14} /> AI
              </span>
            ) : (
              <span className="badge">
                <SparkleIcon size={14} /> Basic parser: AI unavailable
              </span>
            )}
          </div>
          <p>{result.suggestion}</p>
        </div>
      )}
      {error && <div className="alert error">{error}</div>}
      {result && (
        <button type="button" className="btn primary big" onClick={submit} disabled={busy}>
          {busy ? 'Sending…' : 'Submit dispute'}
        </button>
      )}
      <button type="button" className="btn ghost" onClick={onBack} disabled={busy}>
        Back
      </button>
    </div>
  )
}
