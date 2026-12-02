import { useEffect, useRef, useState } from 'react'
import Avatar from '../components/Avatar.jsx'
import { CameraIcon, GripIcon, TrashIcon, UploadIcon } from '../components/icons.jsx'
import { NoticeToast } from '../components/Toast.jsx'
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
  const plainRef = useRef(null) // plain upload (on phones, the system picker also offers the camera)
  const cameraRef = useRef(null) // opens the camera directly on phones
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
  const [drag, setDrag] = useState(null) // { itemId, label, x, y } while an item is being dragged
  const dragRef = useRef(null) // latest pointer position, read by the auto-scroll loop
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

  // ---- Drag an item onto a person with Pointer Events (works with a mouse and with a finger) ----
  const zoneAt = (x, y) => {
    for (const el of document.elementsFromPoint(x, y)) if (el instanceof HTMLElement && el.dataset.zone) return el.dataset.zone
    return ''
  }

  function startDrag(e, item) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    dragRef.current = { id: item.id, pointerId: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false }
    setDrag({ itemId: item.id, label: `${item.name}  ${formatCents(item.cents)}`, x: e.clientX, y: e.clientY })
  }

  function moveDrag(e) {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    d.x = e.clientX
    d.y = e.clientY
    if (!d.moved && Math.hypot(d.x - d.startX, d.y - d.startY) > 8) d.moved = true // a real drag has begun
    setDrag((cur) => cur && { ...cur, x: e.clientX, y: e.clientY })
    setDragOver(zoneAt(e.clientX, e.clientY))
  }

  function endDrag(e, cancelled = false) {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    const zone = cancelled ? '' : zoneAt(e.clientX, e.clientY)
    if (zone && items.some((it) => it.id === d.id)) addPerson(d.id, zone) // dropping on several people splits the item
    dragRef.current = null
    setDrag(null)
    setDragOver('')
  }

  // Once a drag has really started, holding an item near the top or bottom edge scrolls the screen so every roommate and item can be reached.
  const dragging = drag !== null
  useEffect(() => {
    if (!dragging) return undefined
    let raf
    const tick = () => {
      const d = dragRef.current
      const screen = document.querySelector('.screen')
      if (d && d.moved && screen) {
        const r = screen.getBoundingClientRect()
        if (d.y < r.top + 80) screen.scrollTop -= 14
        else if (d.y > r.bottom - 80) screen.scrollTop += 14
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [dragging])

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
      <NoticeToast text={notice} />
      {drag && (
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          {drag.label}
        </div>
      )}
      <h1>Receipts</h1>

      {!started && (
        <div className="card stack">
          <h2>Start with a receipt</h2>
          <p className="muted">Take or upload a photo and the AI lists the items. Then tap or drag each item to the people who got it.</p>
          <input ref={plainRef} type="file" accept="image/*" className="hidden-input" onChange={pickFile} aria-label="Receipt photo, upload" tabIndex={-1} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden-input" onChange={pickFile} aria-label="Receipt photo, camera" tabIndex={-1} />
          <button type="button" className="btn primary big" onClick={() => plainRef.current?.click()}>
            <UploadIcon size={22} /> Upload or take a photo
          </button>
          <button type="button" className="btn big" onClick={() => cameraRef.current?.click()}>
            <CameraIcon size={22} /> Open the camera
          </button>
          {previewUrl && (
            <div className="row">
              <img src={previewUrl} alt="Receipt preview" className="photo-preview" />
              <div className="stack" style={{ flex: 1 }}>
                <span className="muted small-text">{file?.name}</span>
                <button type="button" className="btn primary" disabled={!file || reading} onClick={() => readWithAI(file)}>
                  {reading ? 'Reading…' : 'Read receipt with AI'}
                </button>
              </div>
            </div>
          )}
          {startError && <div className="alert error">{startError}</div>}
          <div className="section-title">No receipt handy?</div>
          <button type="button" className="btn" disabled={reading} onClick={useSampleImage}>
            Try the sample receipt image
          </button>
          <button type="button" className="btn" disabled={reading} onClick={() => loadParsed({ ...SAMPLE_RECEIPT }, 'sample')}>
            Load sample receipt data (no AI)
          </button>
          <button type="button" className="btn ghost" disabled={reading} onClick={startManual}>
            Enter items by hand
          </button>
        </div>
      )}

      {started && (
        <>
          <div className="card stack">
            <div className="row between wrap">
              <div className="row wrap">
                <h2>Items</h2>
                {source === 'ai' && <span className="badge ai">AI</span>}
                {source === 'sample' && <span className="badge">Sample data</span>}
                {source === 'manual' && <span className="badge">Entered by hand</span>}
              </div>
              <button type="button" className="btn small ghost" onClick={resetAll}>
                Start over
              </button>
            </div>

            <label>
              Store or restaurant
              <input value={merchant} onChange={(e) => setMerchant(e.target.value)} maxLength={60} />
            </label>

            <div className="stack" style={{ gap: 8 }}>
              {parsedRows.map((r) => {
                const bad = badRows.some((b) => b.id === r.id)
                return (
                  <div key={r.id} className="item-edit">
                    <input
                      value={r.name}
                      onChange={(e) => updateRow(r.id, { name: e.target.value })}
                      maxLength={60}
                      aria-label="Item name"
                      placeholder="Item"
                      style={bad ? { borderColor: 'var(--owe)' } : undefined}
                    />
                    <input
                      value={r.priceText}
                      onChange={(e) => updateRow(r.id, { priceText: e.target.value })}
                      inputMode="decimal"
                      aria-label="Item price"
                      placeholder="0.00"
                      style={{ textAlign: 'right', ...(bad ? { borderColor: 'var(--owe)' } : {}) }}
                    />
                    <button type="button" className="icon-btn" onClick={() => removeRow(r.id)} aria-label="Remove item">
                      <TrashIcon size={22} />
                    </button>
                  </div>
                )
              })}
            </div>
            <button type="button" className="btn small" onClick={() => setRows((cur) => [...cur, newRow()])}>
              Add item
            </button>

            <div className="two-col">
              <label>
                Tax
                <input value={taxText} onChange={(e) => setTaxText(e.target.value)} inputMode="decimal" />
              </label>
              <label>
                Tip
                <input value={tipText} onChange={(e) => setTipText(e.target.value)} inputMode="decimal" />
              </label>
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

          <div className="card summary-card">
            <div className="summary-line">
              <span className="muted">Items</span>
              <span>{formatCents(subtotal)}</span>
            </div>
            <div className="summary-line">
              <span className="muted">Tax</span>
              <span>{formatCents(taxCents ?? 0)}</span>
            </div>
            <div className="summary-line">
              <span className="muted">Tip</span>
              <span>{formatCents(tipCents ?? 0)}</span>
            </div>
            <div className="summary-line" style={{ alignItems: 'baseline' }}>
              <span>Total</span>
              <span className="summary-total">{formatCents(total)}</span>
            </div>
          </div>

          <div className="card stack">
            <h2>Who got what?</h2>
            <p className="muted">Tap names under an item to share it. You can also drag an item by its grip onto a person. Tax and tip are split in proportion.</p>

            <div className="zones">
              {members.map((m) => {
                const mine = assignedItems.filter((it) => (assign[it.id] ?? []).includes(m.user_id))
                return (
                  <div
                    key={m.user_id}
                    className={`dropzone ${dragOver === m.user_id ? 'over' : ''}`}
                    data-zone={m.user_id}
                  >
                    <div className="who-line">
                      <Avatar name={m.display_name} size={32} />
                      {m.display_name}
                    </div>
                    <div className="dropzone-total">{formatCents(live.byUser[m.user_id] ?? 0)}</div>
                    <div className="muted small-text zone-items">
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
            </div>
            <p className="muted small-text">
              {totalsSoFar ? 'Totals so far include a share of tax and tip.' : 'Totals include a proportional share of tax and tip.'}
            </p>

            <div className="stack">
              {items.length === 0 && <div className="empty">Add items above to assign them.</div>}
              {items.map((it) => {
                const people = assign[it.id] ?? []
                return (
                  <div
                    key={it.id}
                    className={`item-card ${people.length === 0 ? 'unassigned' : ''} ${drag?.itemId === it.id ? 'dragging' : ''}`}
                  >
                    <div className="item-head">
                      <span>{it.name}</span>
                      <span className="row">
                        <span className="item-chip price-chip">{formatCents(it.cents)}</span>
                        <span
                          className="drag-handle"
                          aria-hidden="true"
                          title="Drag onto a person"
                          onPointerDown={(e) => startDrag(e, it)}
                          onPointerMove={moveDrag}
                          onPointerUp={endDrag}
                          onPointerCancel={(e) => endDrag(e, true)}
                        >
                          <GripIcon size={22} />
                        </span>
                      </span>
                    </div>
                    <div className="assign-buttons">
                      {members.map((m) => (
                        <button
                          key={m.user_id}
                          type="button"
                          className={`assign-btn ${people.includes(m.user_id) ? 'on' : ''}`}
                          aria-pressed={people.includes(m.user_id)}
                          onClick={() => toggle(it.id, m.user_id)}
                        >
                          <Avatar name={m.display_name} size={30} />
                          {m.display_name}
                        </button>
                      ))}
                      <button type="button" className="assign-btn" onClick={() => everyone(it.id)}>
                        Everyone
                      </button>
                    </div>
                    {people.length === 0 && <div className="muted small-text">Unassigned</div>}
                  </div>
                )
              })}
            </div>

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

            {unassigned.length > 0 && items.length > 0 && (
              <div className="alert warn">Unassigned: {unassigned.map((i) => i.name).join(', ')}</div>
            )}
            {saveError && <div className="alert error">{saveError}</div>}
            <button type="button" className="btn primary big" onClick={save} disabled={saving}>
              {saving ? 'Saving…' : `Save expense (${formatCents(total)})`}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
