import { useState } from 'react'
import Avatar from './Avatar.jsx'
import { CATEGORIES } from '../lib/categories.js'
import { formatCents, parseDollarsToCents, splitEvenly } from '../lib/money.js'

const MAX_CENTS = 10000000 // $100,000 sanity limit

// initial: { description, amountText, paidBy, category, participantIds, customAmounts }
// onSave receives { description, amountCents, paidBy, category, shares: [{ userId, cents }] }
export default function ExpenseForm({ members, meId, initial = {}, onSave, onCancel, submitLabel = 'Save expense' }) {
  const [description, setDescription] = useState(initial.description ?? '')
  const [amountText, setAmountText] = useState(initial.amountText ?? '')
  const [paidBy, setPaidBy] = useState(initial.paidBy ?? meId)
  const [category, setCategory] = useState(initial.category ?? 'other')
  const [selected, setSelected] = useState(initial.participantIds ?? members.map((m) => m.user_id))
  const [custom, setCustom] = useState(Boolean(initial.customAmounts))
  const [customText, setCustomText] = useState(initial.customAmounts ?? {})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const toggle = (id) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  async function submit(event) {
    event.preventDefault()
    setError('')

    const desc = description.trim()
    if (!desc) return setError('Add a short description, like "Kroger groceries".')
    const amountCents = parseDollarsToCents(amountText)
    if (amountCents === null) return setError('Enter the amount as a number, like 63 or 63.50.')
    if (amountCents <= 0) return setError('The amount must be more than $0.')
    if (amountCents > MAX_CENTS) return setError('That amount is over $100,000. Check for a typo.')
    if (!members.some((m) => m.user_id === paidBy)) return setError('Pick who paid.')
    if (selected.length === 0) return setError('Pick at least one person to split with.')

    let shares
    if (custom) {
      shares = []
      for (const id of selected) {
        const cents = parseDollarsToCents(customText[id] ?? '0')
        if (cents === null) return setError('Custom amounts must be numbers, like 12.50.')
        shares.push({ userId: id, cents })
      }
      const total = shares.reduce((sum, s) => sum + s.cents, 0)
      if (total !== amountCents) {
        return setError(`Custom amounts add up to ${formatCents(total)}, but the total is ${formatCents(amountCents)}.`)
      }
    } else {
      shares = splitEvenly(amountCents, selected).map((s) => ({ userId: s.userId, cents: s.cents }))
    }

    setSaving(true)
    try {
      await onSave({ description: desc, amountCents, paidBy, category, shares })
    } catch (err) {
      setError(err.message || 'Could not save the expense.')
      setSaving(false)
    }
  }

  const previewCents = parseDollarsToCents(amountText)
  const preview =
    !custom && previewCents && previewCents > 0 && selected.length ? splitEvenly(previewCents, selected) : null
  const nameOf = (id) => members.find((m) => m.user_id === id)?.display_name ?? '?'

  return (
    <form className="stack" onSubmit={submit}>
      <label>
        Description
        <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={80} />
      </label>
      <label>
        Amount (USD)
        <input value={amountText} onChange={(e) => setAmountText(e.target.value)} inputMode="decimal" placeholder="0.00" />
      </label>
      <div className="grid2">
        <label>
          Paid by
          <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {members.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.display_name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="stack" style={{ gap: 8 }}>
        <strong>Split between</strong>
        <div className="person-chips">
          {members.map((m) => (
            <label key={m.user_id} className={`person-chip ${selected.includes(m.user_id) ? 'on' : ''}`}>
              <input type="checkbox" checked={selected.includes(m.user_id)} onChange={() => toggle(m.user_id)} />
              <Avatar name={m.display_name} size={32} />
              {m.display_name}
            </label>
          ))}
        </div>
      </div>

      <label className="check-row">
        <input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} />
        Use custom amounts instead of an equal split
      </label>

      {custom && (
        <div className="stack">
          {selected.map((id) => (
            <label key={id}>
              <span className="who-line">
                <Avatar name={nameOf(id)} size={28} />
                {nameOf(id)}
              </span>
              <input
                value={customText[id] ?? ''}
                onChange={(e) => setCustomText({ ...customText, [id]: e.target.value })}
                inputMode="decimal"
                placeholder="0.00"
              />
            </label>
          ))}
        </div>
      )}

      {preview && (
        <div className="muted">
          Equal split: {preview.map((p) => `${nameOf(p.userId)} ${formatCents(p.cents)}`).join(', ')}
        </div>
      )}

      {error && <div className="alert error">{error}</div>}
      <button className="btn primary big" type="submit" disabled={saving}>
        {saving ? 'Saving…' : submitLabel}
      </button>
      {onCancel && (
        <button className="btn ghost" type="button" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      )}
    </form>
  )
}
