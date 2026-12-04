import { useRef, useState } from 'react'
import Avatar from '../components/Avatar.jsx'
import ConfirmSheet from '../components/ConfirmSheet.jsx'
import PeoplePicker from '../components/PeoplePicker.jsx'
import { CheckIcon, ChevronLeftIcon, PlusIcon } from '../components/icons.jsx'
import Scroll from '../components/Scroll.jsx'
import Sheet from '../components/Sheet.jsx'
import { useToast } from '../components/Toast.jsx'
import { Skeleton } from '../components/ui.jsx'
import { useAuth } from '../lib/auth.jsx'
import { addShoppingItem, buyShoppingItem, removeShoppingItem } from '../lib/data.js'
import { useHousehold } from '../lib/household.jsx'
import { formatCents, parseDollarsToCents } from '../lib/money.js'
import { buyPreview, buyShares, forText, inRoommateOrder, itemPeople, shoppingCategory, titleCase, whoLabel } from '../lib/shopping.js'

export default function Shopping() {
  const { household, members, userId, nameOf } = useAuth()
  const toast = useToast()
  const { data: all, loading, error } = useHousehold()
  const data = all && { items: all.shopping }
  const [newItem, setNewItem] = useState('')
  const [adding, setAdding] = useState(null) // { name, selected } while the "who is it for" step is open
  const [buying, setBuying] = useState(null) // the item whose "Add to expenses" step is open
  const [deleting, setDeleting] = useState(null)
  const hold = useRef(null)

  if (error) return <Scroll><div className="alert error">{error}</div></Scroll>
  if (loading && !data) return <Scroll><Skeleton rows={3} height={80} /></Scroll>

  const memberIds = members.map((m) => m.user_id)
  // Newest first, so a new item is at the top of "To buy".
  const toBuy = data.items.filter((i) => !i.bought).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
  const bought = data.items.filter((i) => i.bought).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 8)

  // Step 1: type a name and tap + (or press Enter). That opens the "who is it for" step, it does not add anything yet.
  function startAdd(e) {
    e.preventDefault()
    const name = titleCase(newItem)
    if (!name) return toast.show('Type an item first, like "Paper towels".', 'error')
    if (name.length > 60) return toast.show('Keep the item name under 60 characters.', 'error')
    setAdding({ name, selected: [userId] }) // default: just for you
  }

  async function confirmAdd() {
    const name = titleCase(adding.name)
    if (!name) return toast.show('Give the item a name.', 'error')
    if (name.length > 60) return toast.show('Keep the item name under 60 characters.', 'error')
    if (toBuy.some((i) => i.name.toLowerCase() === name.toLowerCase())) return toast.show(`"${name}" is already on the list.`, 'error')
    try {
      await addShoppingItem({ householdId: household.id, userId, name, forUserIds: memberIds.filter((id) => adding.selected.includes(id)) })
      setAdding(null)
      setNewItem('')
    } catch (err) {
      toast.show(err.message, 'error')
    }
  }

  async function remove(item) {
    setDeleting(null)
    try {
      await removeShoppingItem(item.id)
    } catch (err) {
      toast.show(err.message, 'error')
    }
  }

  // Holding a tile for half a second asks to delete the item.
  const startHold = (item) => {
    clearTimeout(hold.current)
    hold.current = setTimeout(() => setDeleting(item), 550)
  }
  const stopHold = () => clearTimeout(hold.current)

  return (
    <Scroll>
      <div className="v-head">
        <h1 className="v-title">Shopping list</h1>
        <span className="v-count-chip">{toBuy.length} to buy</span>
      </div>

      <form className="v-add-bar" onSubmit={startAdd}>
        <div className="entry">
          <input value={newItem} onChange={(e) => setNewItem(e.target.value)} maxLength={60} placeholder="Add an item" aria-label="New item" />
          <button type="submit" className="plus" aria-label="Add item">
            <PlusIcon size={22} strokeWidth={2.4} />
          </button>
        </div>
      </form>

      <div className="v-label near">TO BUY</div>
      {toBuy.length === 0 ? (
        <div className="v-soft pad muted">The list is empty. Add what the house needs.</div>
      ) : (
        <div className="v-shop-list">
          {toBuy.map((item) => {
            const people = inRoommateOrder(itemPeople(item, memberIds), nameOf)
            const size = people.length >= 4 ? 28 : 34
            return (
              <div key={item.id} className="v-shop-row2" onPointerDown={() => startHold(item)} onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold} onContextMenu={(e) => e.preventDefault()}>
                <button type="button" className="v-check-empty" role="checkbox" aria-checked="false" aria-label={`Mark ${item.name} as bought`} onClick={() => setBuying({ item, buyerId: userId, amountText: '' })} />
                <span className="grow main">
                  <span className="nm">{item.name}</span>
                  <span className="for">{forText({ people, memberIds, nameOf })}</span>
                </span>
                <span className="faces">
                  {people.map((id, k) => (
                    <Avatar key={id} userId={id} size={size} ring style={{ marginLeft: k ? -9 : 0, fontSize: Math.round(size * 0.38) }} />
                  ))}
                </span>
              </div>
            )
          })}
        </div>
      )}
      {toBuy.length > 0 && <div className="hold-hint">Hold an item to delete it.</div>}

      <div className="v-label top-gap">RECENTLY BOUGHT</div>
      <div className="v-soft rows">
        {bought.length === 0 && <div className="muted pad8">Tap the circle on an item when you buy it.</div>}
        {bought.map((item) => (
          <div key={item.id} className="v-bought">
            <span className="v-check-on" aria-hidden="true">
              <CheckIcon size={14} strokeWidth={3.4} />
            </span>
            <span className="grow main">
              <span className="nm">{item.name}</span>
              <span className="sub">
                {item.bought_by === userId ? 'You' : item.bought_by ? nameOf(item.bought_by) : 'Someone'} bought it
                {item.price_cents ? ` · ${formatCents(item.price_cents)}` : ''}
              </span>
            </span>
          </div>
        ))}
      </div>

      <ConfirmSheet target={deleting} title="Delete this item?" body={deleting ? `"${deleting.name}" will be removed from the list.` : ''} onConfirm={remove} onCancel={() => setDeleting(null)} />

      {/* Step 2 of adding: who is it for? */}
      <Sheet open={Boolean(adding)} onClose={() => setAdding(null)} label="Add to list">
        {adding && (
          <div className="stack v-step">
            <div className="step-head">
              <button type="button" className="v-circle small" aria-label="Back" onClick={() => setAdding(null)}>
                <ChevronLeftIcon size={18} strokeWidth={2.4} />
              </button>
              <h2 className="sheet-title">Add to list</h2>
            </div>
            <label>
              Item
              <input value={adding.name} maxLength={60} onChange={(e) => setAdding({ ...adding, name: e.target.value })} aria-label="Item name" />
            </label>
            <div>
              <div className="v-label flush">Who is it for?</div>
              <div className="who-label" aria-live="polite">
                {whoLabel({ selectedIds: adding.selected, meId: userId, memberIds, nameOf })}
              </div>
              <PeoplePicker
                members={members}
                selected={adding.selected}
                locked={userId}
                label="Who is it for?"
                onToggle={(id) => setAdding({ ...adding, selected: adding.selected.includes(id) ? adding.selected.filter((x) => x !== id) : [...adding.selected, id] })}
              />
            </div>
            <button type="button" className="btn primary big" onClick={confirmAdd}>
              Add to list
            </button>
            <button type="button" className="btn ghost" onClick={() => setAdding(null)}>
              Cancel
            </button>
          </div>
        )}
      </Sheet>

      {/* Tapping the circle: who bought it and how much. This makes the expense. */}
      <BuySheet
        state={buying}
        setState={setBuying}
        members={members}
        memberIds={memberIds}
        meId={userId}
        nameOf={nameOf}
        onDone={async (item, buyerId, cents) => {
          const people = itemPeople(item, memberIds)
          const { shares } = buyShares({ amountCents: cents, buyerId, forIds: people })
          try {
            await buyShoppingItem({ householdId: household.id, userId, item, buyerId, amountCents: cents, shares, category: shoppingCategory(item.name) })
            toast.show(`Added ${item.name} to expenses: ${formatCents(cents)}.`)
            setBuying(null)
          } catch (err) {
            toast.show(err.message, 'error')
          }
        }}
      />
    </Scroll>
  )
}

function BuySheet({ state, setState, members, memberIds, meId, nameOf, onDone }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const open = Boolean(state)
  const item = state?.item
  const cents = state ? parseDollarsToCents(state.amountText) : null
  const people = item ? itemPeople(item, memberIds) : []
  const preview = state ? buyPreview({ amountCents: cents ?? 0, buyerId: state.buyerId, forIds: people, meId, nameOf }) : ''
  const close = () => {
    setError('')
    setBusy(false)
    setState(null)
  }
  async function submit() {
    setError('')
    if (cents === null) return setError('Enter the amount as a number, like 4 or 4.50.')
    if (cents <= 0) return setError('The amount must be more than $0.')
    if (cents > 10000000) return setError('That amount is over $100,000. Check for a typo.')
    setBusy(true)
    await onDone(item, state.buyerId, cents)
    setBusy(false)
  }
  return (
    <Sheet open={open} onClose={close} label="Add to expenses">
      {state && (
        <div className="stack v-step">
          <div className="step-head">
            <button type="button" className="v-circle small" aria-label="Back" onClick={close}>
              <ChevronLeftIcon size={18} strokeWidth={2.4} />
            </button>
            <h2 className="sheet-title">{item.name}</h2>
          </div>
          <div>
            <div className="v-label flush">Who bought it?</div>
            <PeoplePicker members={members} selected={[state.buyerId]} label="Who bought it?" onToggle={(id) => setState({ ...state, buyerId: id })} />
          </div>
          <label>
            How much?
            <input value={state.amountText} onChange={(e) => {
              setError('')
              setState({ ...state, amountText: e.target.value })
            }} inputMode="decimal" placeholder="0.00" aria-label="Amount in dollars" />
          </label>
          <div className="buy-preview" aria-live="polite">
            {preview}
          </div>
          {error && <div className="alert error">{error}</div>}
          <button type="button" className="btn primary big" disabled={busy} onClick={submit}>
            {busy ? 'Saving…' : 'Add to expenses'}
          </button>
          <button type="button" className="btn ghost" onClick={close}>
            Cancel
          </button>
        </div>
      )}
    </Sheet>
  )
}
