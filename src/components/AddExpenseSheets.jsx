import { useEffect, useRef, useState } from 'react'
import { parseExpenseText } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { addExpense } from '../lib/data.js'
import { formatCents } from '../lib/money.js'
import { ROOMMATES } from '../lib/roommates.js'
import ExpenseForm from './ExpenseForm.jsx'
import { SparkleIcon } from './icons.jsx'
import Sheet from './Sheet.jsx'
import { useToast } from './Toast.jsx'

const EXAMPLE = `I paid $63 at Kroger, split between me, ${ROOMMATES[1]}, and ${ROOMMATES[2]}.`

// The two "add an expense" sheets opened from the + button: "Type it" (a sentence) and "Add manually" (a form).
export default function AddExpenseSheets({ mode, onClose, initialText = '', onResult }) {
  const { household, members, userId } = useAuth()
  const toast = useToast()

  async function save(payload, source) {
    await addExpense({ householdId: household.id, userId, source, ...payload })
    toast.show(`Saved "${payload.description}" for ${formatCents(payload.amountCents)}.`)
    onClose(true)
  }

  return (
    <>
      <Sheet open={mode === 'type'} onClose={onClose} label="Type an expense" tall>
        {mode === 'type' && <TypeIt members={members} userId={userId} onSave={save} initialText={initialText} onResult={onResult} />}
      </Sheet>
      <Sheet open={mode === 'manual'} onClose={onClose} label="Add an expense manually" tall>
        {mode === 'manual' && (
          <div className="stack">
            <h2 className="sheet-title">Add an expense</h2>
            <ExpenseForm members={members} meId={userId} onSave={(payload) => save(payload, 'manual')} onCancel={onClose} submitLabel="Save expense" />
          </div>
        )}
      </Sheet>
    </>
  )
}

function TypeIt({ members, userId, onSave, initialText, onResult }) {
  const [text, setText] = useState(initialText)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null) // { source, parsed, key }
  const box = useRef(null)

  useEffect(() => {
    if (initialText.trim()) {
      readText(initialText) // came from the Add page: read it right away
      return undefined
    }
    const t = setTimeout(() => box.current?.focus(), 120)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function readText(override) {
    setError('')
    setPreview(null)
    const sentence = (typeof override === 'string' ? override : text).trim()
    if (!sentence) return setError('Type what you paid for first, like: ' + EXAMPLE)
    setBusy(true)
    try {
      const result = await parseExpenseText(sentence, members, userId)
      setPreview({ ...result, key: Math.random() })
      onResult?.(result.source)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const p = preview?.parsed
  return (
    <div className="stack">
      <h2 className="sheet-title">Type it</h2>
      <textarea ref={box} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={EXAMPLE} aria-label="Describe the expense" />
      <div className="row wrap">
        <button type="button" className="btn primary" onClick={() => readText()} disabled={busy}>
          <SparkleIcon size={20} />
          {busy ? 'Reading…' : 'Read it'}
        </button>
        <button type="button" className="btn ghost small" onClick={() => setText(EXAMPLE)} disabled={busy}>
          Use example
        </button>
      </div>
      {error && <div className="alert error">{error}</div>}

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
              {p.amountCents === 0 ? 'The amount is $0, so there is nothing to split. Enter the real amount below.' : 'I could not find an amount. Fill it in below, then save.'}
            </div>
          )}
          {p.unknownNames?.length > 0 && (
            <div className="alert warn">
              {p.unknownNames.join(', ')} {p.unknownNames.length === 1 ? 'is' : 'are'} not in this household, so they {p.unknownNames.length === 1 ? 'was' : 'were'} left out of the split.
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
            onSave={(payload) => onSave(payload, preview.source === 'ai' ? 'nl-ai' : 'nl-basic')}
            onCancel={() => setPreview(null)}
          />
        </div>
      )}
    </div>
  )
}
