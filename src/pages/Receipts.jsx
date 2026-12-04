import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Avatar from '../components/Avatar.jsx'
import { CameraIcon, ChevronLeftIcon, GripIcon, TrashIcon, UploadIcon } from '../components/icons.jsx'
import Scroll from '../components/Scroll.jsx'
import { useToast } from '../components/Toast.jsx'
import { parseReceiptImage } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { CATEGORIES } from '../lib/categories.js'
import { addExpense } from '../lib/data.js'
import { formatCents, parseDollarsToCents } from '../lib/money.js'
import { SAMPLE_RECEIPT } from '../lib/receipt.js'
import { splitReceipt } from '../lib/receiptSplit.js'

const MAX_FILE_BYTES = 5 * 1024 * 1024
const centsToText = (c) => (c / 100).toFixed(2)
const LONG_PRESS_MS = 480

export default function Receipts() {
  const { household, members, userId } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const nextId = useRef(1)
  const plainRef = useRef(null)
  const cameraRef = useRef(null)
  const newRow = (name = '', priceText = '') => ({ id: nextId.current++, name, priceText })


  // The steps of this flow live in the browser history: start -> preview (a photo was picked) -> assign.
  // Going forward adds an entry, going back removes one, so "<" and the browser Back button always agree and nothing loops.
  const routeStep = location.state?.step ?? 'start'
  const goStep = (step) => navigate(location.pathname, { state: { step } })
  const backOneStep = () => navigate(-1)
  const exitFlow = () => {
    // Back to where the person came from. If this page was opened directly there is nowhere to go back to, so go Home.
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else navigate('/', { replace: true })
  }

  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [reading, setReading] = useState(false)
  const [startError, setStartError] = useState('')

  const [started, setStarted] = useState(false)
  const [source, setSource] = useState('manual')
  const [merchant, setMerchant] = useState('')
  const [rows, setRows] = useState([])
  const [taxText, setTaxText] = useState('') // empty = 8.25% of the items
  const [category, setCategory] = useState('dining')
  const [assign, setAssign] = useState({}) // rowId -> userId
  const [absent, setAbsent] = useState([]) // userIds marked "didn't go"
  const [selected, setSelected] = useState(null) // an item picked for tap-then-tap assignment
  const [editing, setEditing] = useState(false)
  const [dragOver, setDragOver] = useState('')
  const [drag, setDrag] = useState(null)
  const dragRef = useRef(null)
  const press = useRef({ timer: null, fired: false })
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl])

  useEffect(() => {
    const hasData = started || previewUrl
    if (routeStep === 'start' && hasData) resetAll()
    else if (routeStep === 'preview' && started) setStarted(false) // back from assigning to the photo preview
    else if (routeStep !== 'start' && !hasData) navigate(location.pathname, { state: { step: 'start' }, replace: true }) // e.g. after a reload
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeStep])

  function resetAll() {
    setFile(null)
    setPreviewUrl('')
    setStarted(false)
    setRows([])
    setAssign({})
    setAbsent([])
    setSelected(null)
    setMerchant('')
    setTaxText('')
    setStartError('')
    setSaveError('')
    setEditing(false)
  }

  function loadParsed(parsed, from) {
    setSource(from)
    setMerchant(parsed.merchant ?? '')
    setRows(parsed.items.map((it) => newRow(it.name, centsToText(it.cents))))
    setTaxText(parsed.taxCents > 0 ? centsToText(parsed.taxCents) : '')
    setAssign({})
    setAbsent([])
    setSelected(null)
    setEditing(false)
    setStarted(true)
    if (routeStep !== 'assign') goStep('assign')
  }

  function pickFile(event) {
    setStartError('')
    const f = event.target.files?.[0]
    if (!f) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) return setStartError('Upload a PNG, JPEG or WebP image.')
    if (f.size > MAX_FILE_BYTES) return setStartError('That image is over 5 MB. Use a smaller one.')
    setFile(f)
    setPreviewUrl(URL.createObjectURL(f))
    goStep('preview')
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
      goStep('preview')
      await readWithAI(f)
    } catch {
      setStartError('Could not load the sample receipt image.')
    }
  }

  function startManual() {
    setSource('manual')
    setMerchant('')
    setRows([newRow(), newRow()])
    setTaxText('')
    setAssign({})
    setAbsent([])
    setEditing(true)
    setStarted(true)
    goStep('assign')
  }

  // ---- derived values ----
  const parsedRows = rows.map((r) => ({ ...r, cents: parseDollarsToCents(r.priceText), nameOk: r.name.trim().length > 0 }))
  const blank = (r) => !r.name.trim() && !r.priceText.trim()
  const badRows = parsedRows.filter((r) => !blank(r) && (!r.nameOk || !r.cents || r.cents <= 0))
  const items = parsedRows.filter((r) => !blank(r) && r.nameOk && r.cents && r.cents > 0).map((r) => ({ id: r.id, name: r.name.trim(), cents: r.cents }))
  const taxParsed = taxText.trim() ? parseDollarsToCents(taxText) : null
  const taxOk = !taxText.trim() || taxParsed !== null
  const attendees = members.map((m) => m.user_id).filter((id) => !absent.includes(id))
  const split = splitReceipt({ items, assignments: assign, attendees, payerId: userId, taxCents: taxOk ? taxParsed : null })
  const totalCents = split.ok ? split.totalCents : items.reduce((s, it) => s + it.cents, 0)

  const updateRow = (id, patch) => setRows((cur) => cur.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const removeRow = (id) => {
    setRows((cur) => cur.filter((r) => r.id !== id))
    setAssign((cur) => {
      const next = { ...cur }
      delete next[id]
      return next
    })
  }
  const give = (itemId, personId) => {
    if (!attendees.includes(personId)) return
    setAssign((cur) => ({ ...cur, [itemId]: personId }))
    setSelected(null)
  }
  const unassign = (itemId) =>
    setAssign((cur) => {
      const next = { ...cur }
      delete next[itemId]
      return next
    })

  // ---- Drag an item onto a person (Pointer Events: mouse and touch) ----
  const zoneAt = (x, y) => {
    for (const el of document.elementsFromPoint(x, y)) if (el instanceof HTMLElement && el.dataset.zone) return el.dataset.zone
    return ''
  }
  // A drag can never get stuck: it always ends on pointerup, pointercancel, lostpointercapture, window blur or the tab
  // being hidden, and always puts the item back and releases the lock. A second pointerdown is ignored while a drag is
  // active (unless the active one has gone silent for 3 seconds, which means its end event was lost).
  function releaseDrag(pointerId) {
    const d = dragRef.current
    if (d) {
      try {
        if (pointerId !== undefined) d.el?.releasePointerCapture?.(pointerId)
      } catch {
        // already released
      }
    }
    dragRef.current = null
    setDrag(null)
    setDragOver('')
  }
  function startDrag(e, item) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const active = dragRef.current
    if (active && Date.now() - active.t < 3000) return // one drag at a time
    if (active) releaseDrag(active.pointerId)
    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId)
    } catch {
      // some browsers refuse capture for a pointer that already ended; the window listeners below still clean up
    }
    dragRef.current = { id: item.id, pointerId: e.pointerId, el: e.currentTarget, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false, t: Date.now() }
    setDrag({ itemId: item.id, name: item.name, cents: item.cents, x: e.clientX, y: e.clientY })
  }
  function moveDrag(e) {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    d.x = e.clientX
    d.y = e.clientY
    d.t = Date.now()
    if (!d.moved && Math.hypot(d.x - d.startX, d.y - d.startY) > 8) d.moved = true
    setDrag((cur) => cur && { ...cur, x: e.clientX, y: e.clientY })
    setDragOver(zoneAt(e.clientX, e.clientY))
  }
  function endDrag(e, cancelled = false) {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    const zone = cancelled ? '' : zoneAt(e.clientX, e.clientY)
    if (zone && d.moved) give(d.id, zone)
    else if (!d.moved && !cancelled) setSelected((cur) => (cur === d.id ? null : d.id)) // a tap on the grip selects the item
    releaseDrag(e.pointerId)
  }
  const dragging = drag !== null
  useEffect(() => {
    if (!dragging) return undefined
    const stop = () => releaseDrag(dragRef.current?.pointerId)
    const hidden = () => document.visibilityState === 'hidden' && stop()
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [dragging])
  useEffect(() => {
    if (!dragging) return undefined
    let raf
    const tick = () => {
      const d = dragRef.current
      const sc = document.querySelector('.scroll')
      if (d && d.moved && sc && !zoneAt(d.x, d.y)) {
        const r = sc.getBoundingClientRect()
        if (d.y < r.top + 80) sc.scrollTop -= 14
        else if (d.y > r.bottom - 80) sc.scrollTop += 14
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [dragging])

  // Long-press a person to mark them "didn't go". A short tap gives them the selected item.
  const pressStart = (id) => {
    press.current.fired = false
    clearTimeout(press.current.timer)
    press.current.timer = setTimeout(() => {
      press.current.fired = true
      setAbsent((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
    }, LONG_PRESS_MS)
  }
  const pressEnd = () => clearTimeout(press.current.timer)
  const personClick = (id) => {
    if (press.current.fired) return
    if (selected !== null) give(selected, id)
  }

  async function save() {
    setSaveError('')
    if (badRows.length) return setSaveError('Fix the items marked in red first. Each needs a name and a price above $0.')
    if (items.length === 0) return setSaveError('Add at least one item.')
    if (!taxOk) return setSaveError('Tax must be a number, like 5.55, or empty for 8.25%.')
    if (!split.ok) return setSaveError(split.error)
    setSaving(true)
    try {
      await addExpense({
        householdId: household.id,
        userId,
        description: merchant.trim() || 'Receipt',
        amountCents: split.totalCents,
        paidBy: userId,
        category,
        source: 'receipt',
        shares: split.rows.map((r) => ({ userId: r.userId, cents: r.cents, itemName: r.itemName })),
      })
      toast.show(`Saved "${merchant.trim() || 'Receipt'}" for ${formatCents(split.totalCents)}.`)
      navigate('/expenses')
    } catch (err) {
      setSaveError(err.message)
      setSaving(false)
    }
  }

  const ghost = drag && (
    <div className="v-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
      <span>{drag.name}</span>
      <b>{formatCents(drag.cents)}</b>
    </div>
  )

  // ---- Step 1: get a receipt ----
  if (!started) {
    return (
      <Scroll className="no-bar">
        <div className="v-head back">
          <button type="button" className="v-circle" aria-label="Back" onClick={previewUrl ? backOneStep : exitFlow}>
            <ChevronLeftIcon size={20} strokeWidth={2.4} />
          </button>
          <div className="grow">
            <h1 className="v-title sm">Scan receipt</h1>
            <div className="v-sub">Take or upload a photo, then drag items onto people.</div>
          </div>
        </div>
        <div className="v-soft pad stack">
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
          <div className="v-label">NO RECEIPT HANDY?</div>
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
      </Scroll>
    )
  }

  // ---- Step 2: drag items onto people ----
  return (
    <>
      <Scroll className="no-bar receipt">
        {ghost}
        <div className="v-head back">
          <button type="button" className="v-circle" aria-label="Back" onClick={routeStep === 'assign' ? backOneStep : resetAll}>
            <ChevronLeftIcon size={20} strokeWidth={2.4} />
          </button>
          <div className="grow minw">
            <h1 className="v-title sm ellip">{merchant.trim() || 'Receipt'}</h1>
            <div className="v-sub">{editing ? 'Edit the items, tax and category.' : 'Drag items onto people.'}</div>
          </div>
          <button type="button" className="v-pill dark" aria-pressed={editing} onClick={() => setEditing((v) => !v)}>
            {editing ? 'Done' : 'Edit'}
          </button>
        </div>

        <div className="v-soft people">
          {members.map((m) => {
            const out = absent.includes(m.user_id)
            const total = split.ok ? split.itemTotals[m.user_id] ?? 0 : 0
            return (
              <button
                key={m.user_id}
                type="button"
                className={`rcp ${out ? 'out' : ''} ${!out && total <= 0 ? 'idle' : ''} ${dragOver === m.user_id ? 'over' : ''}`}
                data-zone={m.user_id}
                aria-label={`${m.display_name}${out ? ", didn't go" : ''}. Tap to give the selected item, hold to toggle didn't go.`}
                aria-pressed={!out}
                onPointerDown={() => pressStart(m.user_id)}
                onPointerUp={pressEnd}
                onPointerLeave={pressEnd}
                onPointerCancel={pressEnd}
                onContextMenu={(e) => e.preventDefault()}
                onClick={() => personClick(m.user_id)}
              >
                <Avatar userId={m.user_id} size={48} />
                <span className={`tot ${out ? '' : total > 0 ? 'has' : ''}`}>{out ? '—' : formatCents(total)}</span>
              </button>
            )
          })}
        </div>

        {editing && (
          <div className="v-soft pad stack tight edit-card">
            <label>
              Store or restaurant
              <input value={merchant} onChange={(e) => setMerchant(e.target.value)} maxLength={60} />
            </label>
            {parsedRows.map((r) => {
              const bad = badRows.some((b) => b.id === r.id)
              return (
                <div key={r.id} className="item-edit">
                  <input value={r.name} onChange={(e) => updateRow(r.id, { name: e.target.value })} maxLength={60} aria-label="Item name" placeholder="Item" style={bad ? { borderColor: 'var(--v-red)' } : undefined} />
                  <input value={r.priceText} onChange={(e) => updateRow(r.id, { priceText: e.target.value })} inputMode="decimal" aria-label="Item price" placeholder="0.00" style={{ textAlign: 'right', ...(bad ? { borderColor: 'var(--v-red)' } : {}) }} />
                  <button type="button" className="icon-btn" onClick={() => removeRow(r.id)} aria-label="Remove item">
                    <TrashIcon size={22} />
                  </button>
                </div>
              )
            })}
            <button type="button" className="btn small" onClick={() => setRows((cur) => [...cur, newRow()])}>
              Add item
            </button>
            <div className="two-col">
              <label>
                Tax (empty = 8.25%)
                <input value={taxText} onChange={(e) => setTaxText(e.target.value)} inputMode="decimal" placeholder={centsToText(split.ok ? split.taxCents : 0)} />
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
            <button type="button" className="btn small ghost" onClick={() => { navigate(location.pathname, { state: { step: 'start' }, replace: true }); resetAll() }}>
              Start over
            </button>
          </div>
        )}

        <div className="v-soft items">
          {items.length === 0 && <div className="muted pad8">Tap Edit to add items.</div>}
          {items.map((it) => {
            const who = assign[it.id] && attendees.includes(assign[it.id]) ? assign[it.id] : null
            return (
              <div key={it.id} className={`rc-it ${who ? 'done' : ''} ${selected === it.id ? 'sel' : ''} ${drag?.itemId === it.id ? 'lifted' : ''}`} onClick={() => !who && setSelected((cur) => (cur === it.id ? null : it.id))}>
                {who ? (
                  <span className="grip none" />
                ) : (
                  <span className="grip" aria-hidden="true" title="Drag onto a person" onPointerDown={(e) => startDrag(e, it)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={(e) => endDrag(e, true)} onLostPointerCapture={(e) => endDrag(e, true)} onClick={(e) => e.stopPropagation()}>
                    <GripIcon size={14} />
                  </span>
                )}
                <span className="nm">{it.name}</span>
                <span className="pr">{formatCents(it.cents)}</span>
                {who ? (
                  <button type="button" className="given" aria-label={`Remove ${it.name} from the person who has it`} onClick={() => unassign(it.id)}>
                    <Avatar userId={who} size={28} />
                  </button>
                ) : (
                  <span className="given empty" />
                )}
              </div>
            )
          })}
        </div>
        <div className="v-note">Tax is added when you save.</div>
        {saveError && <div className="alert error">{saveError}</div>}
        {badRows.length > 0 && <div className="alert error">Some rows need a name and a price above $0. They are outlined in red.</div>}
        {!taxOk && <div className="alert error">Tax must be a number, like 5.55.</div>}
      </Scroll>
      <div className="v-save-bar">
        <button type="button" className="v-save" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : `Save expense · ${formatCents(totalCents)}`}
        </button>
      </div>
    </>
  )
}
