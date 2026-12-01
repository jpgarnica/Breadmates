import { useEffect, useRef, useState } from 'react'
import { parseReceiptImage } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { CATEGORIES } from '../lib/categories.js'
import { addExpense } from '../lib/data.js'
import { formatCents, parseDollarsToCents } from '../lib/money.js'
import { computeReceiptShares, SAMPLE_RECEIPT } from '../lib/receipt.js'

const MAX_FILE_BYTES = 5 * 1024 * 1024
const centsToText = (c) => (c / 100).toFixed(2)

export default function Receipts() {
  const { household, members, userId } = useAuth()
  const nextId = useRef(1)
  const newRow = (name = '', priceText = '') => ({ id: nextId.current++, name, priceText })

  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [reading, setReading] = useState(false)
  const [startError, setStartError] = useState('')

  const [started, setStarted] = useState(false)
  const [source, setSource] = useState('manual') // 'ai' | 'manual' | 'sample'
  const [merchant, setMerchant] = useState('')
  const [rows, setRows] = useState([])
  const [taxText, setTaxText] = useState('0.00')
  const [tipText, setTipText] = useState('0.00')
  const [printedTotal, setPrintedTotal] = useState(null)
  const [assign, setAssign] = useState({}) // rowId -> [userId]
  const [paidBy, setPaidBy] = useState(userId)
  const [category, setCategory] = useState('dining')
  const [dragOver, setDragOver] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl])

  function resetAll() {
    setFile(null)
    setPreviewUrl('')
    setStarted(false)
    setRows([])
    setAssign({})
    setMerchant('')
    setTaxText('0.00')
    setTipText('0.00')
    setPrintedTotal(null)
    setStartError('')
    setSaveError('')
  }

  function loadParsed(parsed, from) {
    setSource(from)
    setMerchant(parsed.merchant ?? '')
    setRows(parsed.items.map((it) => newRow(it.name, centsToText(it.cents))))
    setTaxText(centsToText(parsed.taxCents))
    setTipText(centsToText(parsed.tipCents))
    setPrintedTotal(from === 'ai' ? parsed.totalCents : null)
    setAssign({})
    setStarted(true)
    setNotice('')
  }

  function pickFile(event) {
    setStartError('')
    const f = event.target.files?.[0]
    if (!f) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) {
      setStartError('Upload a PNG, JPEG or WebP image.')
      return
    }
    if (f.size > MAX_FILE_BYTES) {
      setStartError('That image is over 5 MB. Use a smaller one.')
      return
    }
    setFile(f)
    setPreviewUrl(URL.createObjectURL(f))
  }

  async function readWithAI(imageFile) {
    setStartError('')
    setReading(true)
    try {
      const result = await parseReceiptImage(imageFile)
      if (result.source === 'ai') loadParsed(result.parsed, 'ai')
      else setStartError(`${result.message} Enter the items by hand, or load the sample receipt data.`)
    } catch (err) {
      setStartError(err.message)
    } finally {
      setReading(false)
    }
  }

  async function useSampleImage() {
    setStartError('')
    try {
      const res = await fetch('/sample-receipt.png')
      const blob = await res.blob()
      const f = new File([blob], 'sample-receipt.png', { type: 'image/png' })
      setFile(f)
      setPreviewUrl(URL.createObjectURL(f))
      await readWithAI(f)
    } catch {
      setStartError('Could not load the sample receipt image.')
    }
  }

  function startManual() {
    setSource('manual')
    setMerchant('')
    setRows([newRow(), newRow()])
    setTaxText('0.00')
    setTipText('0.00')
    setPrintedTotal(null)
    setAssign({})
    setStarted(true)
  }

  // ---- derived values ----
  const parsedRows = rows.map((r) => ({ ...r, cents: parseDollarsToCents(r.priceText), nameOk: r.name.trim().length > 0 }))
  const blank = (r) => !r.name.trim() && !r.priceText.trim()
  const badRows = parsedRows.filter((r) => !blank(r) && (!r.nameOk || !r.cents || r.cents <= 0))
  const items = parsedRows.filter((r) => !blank(r) && r.nameOk && r.cents && r.cents > 0).map((r) => ({ id: r.id, name: r.name.trim(), cents: r.cents }))
  const taxCents = parseDollarsToCents(taxText || '0')
  const tipCents = parseDollarsToCents(tipText || '0')
  const extrasOk = taxCents !== null && tipCents !== null
  const subtotal = items.reduce((s, it) => s + it.cents, 0)
  const total = subtotal + (taxCents ?? 0) + (tipCents ?? 0)
  const unassigned = items.filter((it) => (assign[it.id] ?? []).length === 0)
  const mismatch = printedTotal !== null && printedTotal !== total ? printedTotal - total : 0

  // Live totals from whatever is assigned so far.
  const assignedItems = items.filter((it) => (assign[it.id] ?? []).length > 0)
  const live = assignedItems.length && extrasOk
    ? computeReceiptShares({ items: assignedItems, assignments: assign, taxCents, tipCents })
    : { ok: false, byUser: {}, rows: [] }
  const totalsSoFar = unassigned.length > 0

  const nameOf = (id) => members.find((m) => m.user_id === id)?.display_name ?? '?'

  function addPerson(rowId, personId) {
    setAssign((cur) => {
      const list = cur[rowId] ?? []
      return list.includes(personId) ? cur : { ...cur, [rowId]: [...list, personId] }
    })
  }
  function toggle(rowId, personId) {
    setAssign((cur) => {
      const list = cur[rowId] ?? []
      return { ...cur, [rowId]: list.includes(personId) ? list.filter((p) => p !== personId) : [...list, personId] }
    })
  }
  const everyone = (rowId) => setAssign((cur) => ({ ...cur, [rowId]: members.map((m) => m.user_id) }))
  const updateRow = (id, patch) => setRows((cur) => cur.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const removeRow = (id) => {
    setRows((cur) => cur.filter((r) => r.id !== id))
    setAssign((cur) => {
      const next = { ...cur }
      delete next[id]
      return next
    })
  }

  function onDrop(event, personId) {
    event.preventDefault()
    setDragOver('')
    const id = Number(event.dataTransfer.getData('text/plain'))
    if (items.some((it) => it.id === id)) addPerson(id, personId)
  }

  async function save() {
    setSaveError('')
    if (badRows.length) return setSaveError('Fix the items marked in red first. Each needs a name and a price above $0.')
    if (items.length === 0) return setSaveError('Add at least one item.')
    if (!extrasOk) return setSaveError('Tax and tip must be numbers, like 5.55.')
    if (unassigned.length) return setSaveError(`Assign every item first. Still unassigned: ${unassigned.map((i) => i.name).join(', ')}.`)
    const result = computeReceiptShares({ items, assignments: assign, taxCents, tipCents })
    if (!result.ok) return setSaveError(result.error)
    setSaving(true)
    try {
      await addExpense({
        householdId: household.id,
        userId,
        description: merchant.trim() || 'Receipt',
        amountCents: total,
        paidBy,
        category,
        source: 'receipt',
        shares: result.rows.map((r) => ({ userId: r.userId, cents: r.cents, itemName: r.itemName })),
      })
      setNotice(`Saved "${merchant.trim() || 'Receipt'}" for ${formatCents(total)}. Check the Dashboard for updated balances.`)
      resetAll()
    } catch (err) {
      setSaveError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="stack">
      <h1>Receipts</h1>
      {notice && <div className="alert ok">{notice}</div>}

      {!started && (
        <div className="card stack">
          <h2>Start with a receipt</h2>
          <p className="muted">Upload a photo, and the AI lists the items. Then drag each item to the people who got it.</p>
          <div className="row wrap">
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={pickFile} aria-label="Receipt image" />
            <button className="btn primary" disabled={!file || reading} onClick={() => readWithAI(file)}>
              {reading ? 'Reading…' : 'Read receipt with AI'}
            </button>
          </div>
          <div className="row wrap">
            <button className="btn" disabled={reading} onClick={useSampleImage}>
              Try the sample receipt image
            </button>
            <button className="btn" disabled={reading} onClick={() => loadParsed({ ...SAMPLE_RECEIPT }, 'sample')}>
              Load sample receipt data (no AI)
            </button>
            <button className="btn" disabled={reading} onClick={startManual}>
              Enter items by hand
            </button>
          </div>
          {previewUrl && <img src={previewUrl} alt="Receipt preview" style={{ maxWidth: '280px', border: '1px solid var(--line)' }} />}
          {startError && <div className="alert error">{startError}</div>}
        </div>
      )}

      {started && (
        <>
          <div className="card stack">
            <div className="row wrap between">
              <div className="row wrap">
                <h2 style={{ margin: 0 }}>Items</h2>
                {source === 'ai' && <span className="badge ai">AI</span>}
                {source === 'sample' && <span className="badge">Sample data</span>}
                {source === 'manual' && <span className="badge">Entered by hand</span>}
              </div>
              <button className="btn small" onClick={resetAll}>
                Start over
              </button>
            </div>

            <label>
              Store or restaurant
              <input value={merchant} onChange={(e) => setMerchant(e.target.value)} maxLength={60} />
            </label>

            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="num">Price</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {parsedRows.map((r) => {
                  const bad = badRows.some((b) => b.id === r.id)
                  return (
                    <tr key={r.id}>
                      <td>
                        <input
                          value={r.name}
                          onChange={(e) => updateRow(r.id, { name: e.target.value })}
                          maxLength={60}
                          aria-label="Item name"
                          style={bad ? { borderColor: 'var(--bad)', width: '100%' } : { width: '100%' }}
                        />
                      </td>
                      <td className="num">
                        <input
                          value={r.priceText}
                          onChange={(e) => updateRow(r.id, { priceText: e.target.value })}
                          inputMode="decimal"
                          aria-label="Item price"
                          style={{ width: '6.5rem', textAlign: 'right', ...(bad ? { borderColor: 'var(--bad)' } : {}) }}
                        />
                      </td>
                      <td className="num">
                        <button className="btn small danger" onClick={() => removeRow(r.id)} aria-label="Remove item">
                          Remove
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <div>
              <button className="btn small" onClick={() => setRows((cur) => [...cur, newRow()])}>
                Add item
              </button>
            </div>

            <div className="row wrap">
              <label>
                Tax
                <input value={taxText} onChange={(e) => setTaxText(e.target.value)} inputMode="decimal" style={{ width: '7rem' }} />
              </label>
              <label>
                Tip
                <input value={tipText} onChange={(e) => setTipText(e.target.value)} inputMode="decimal" style={{ width: '7rem' }} />
              </label>
              <div>
                <div className="muted">Total (items + tax + tip)</div>
                <div className="money" style={{ fontSize: '1.4rem' }}>{formatCents(total)}</div>
              </div>
            </div>

            {badRows.length > 0 && <div className="alert error">Some rows need a name and a price above $0. They are outlined in red.</div>}
            {!extrasOk && <div className="alert error">Tax and tip must be numbers, like 5.55.</div>}
            {mismatch !== 0 && (
              <div className="alert warn">
                The receipt says {formatCents(printedTotal)}, but the items plus tax and tip add up to {formatCents(total)} (difference{' '}
                {formatCents(Math.abs(mismatch))}). Fix an item, the tax or the tip. Saving uses {formatCents(total)}.
              </div>
            )}
          </div>

          <div className="card stack">
            <h2>Assign items</h2>
            <p className="muted">
              Drag an item onto a person. Drop it on several people to split it between them. Or use the buttons on each item.
            </p>
            <div className="assign-layout">
              <div className="stack">
                {items.length === 0 && <div className="empty">Add items above to assign them.</div>}
                {items.map((it) => {
                  const people = assign[it.id] ?? []
                  return (
                    <div
                      key={it.id}
                      className={`item-card ${people.length === 0 ? 'unassigned' : ''}`}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', String(it.id))
                        e.dataTransfer.effectAllowed = 'copy'
                      }}
                    >
                      <div className="row between">
                        <strong>{it.name}</strong>
                        <span className="money">{formatCents(it.cents)}</span>
                      </div>
                      <div className="row wrap">
                        {members.map((m) => (
                          <button
                            key={m.user_id}
                            type="button"
                            className={`chipbtn ${people.includes(m.user_id) ? 'on' : ''}`}
                            aria-pressed={people.includes(m.user_id)}
                            onClick={() => toggle(it.id, m.user_id)}
                          >
                            {m.display_name}
                          </button>
                        ))}
                        <button type="button" className="chipbtn" onClick={() => everyone(it.id)}>
                          Everyone
                        </button>
                      </div>
                      {people.length === 0 && <div className="muted">Unassigned</div>}
                    </div>
                  )
                })}
              </div>

              <div className="stack">
                {members.map((m) => {
                  const mine = assignedItems.filter((it) => (assign[it.id] ?? []).includes(m.user_id))
                  return (
                    <div
                      key={m.user_id}
                      className={`dropzone ${dragOver === m.user_id ? 'over' : ''}`}
                      onDragOver={(e) => {
                        e.preventDefault()
                        setDragOver(m.user_id)
                      }}
                      onDragLeave={() => setDragOver('')}
                      onDrop={(e) => onDrop(e, m.user_id)}
                    >
                      <div className="row between">
                        <strong>{m.display_name}</strong>
                        <span className="money">{formatCents(live.byUser[m.user_id] ?? 0)}</span>
                      </div>
                      <div className="muted">
                        {mine.length === 0
                          ? 'Drop items here'
                          : mine
                              .map((it) => {
                                const n = (assign[it.id] ?? []).length
                                return n > 1 ? `${it.name} (1/${n})` : it.name
                              })
                              .join(', ')}
                      </div>
                    </div>
                  )
                })}
                <div className="muted">
                  {totalsSoFar ? 'Totals so far include a share of tax and tip.' : 'Totals include a proportional share of tax and tip.'}
                </div>
              </div>
            </div>

            <div className="row wrap">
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

            {unassigned.length > 0 && items.length > 0 && (
              <div className="alert warn">Unassigned: {unassigned.map((i) => i.name).join(', ')}</div>
            )}
            {saveError && <div className="alert error">{saveError}</div>}
            <div>
              <button className="btn primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : `Save expense (${formatCents(total)})`}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
