import { useState } from 'react'
import Avatar from '../components/Avatar.jsx'
import { CartIcon, CheckIcon } from '../components/icons.jsx'
import { NoticeToast } from '../components/Toast.jsx'
import { EmptyState, Skeleton } from '../components/ui.jsx'
import { useAuth } from '../lib/auth.jsx'
import {
  addShoppingItem,
  contributeToPool,
  fetchShopping,
  markBought,
  removeShoppingItem,
  useAsync,
} from '../lib/data.js'
import { formatCents, parseDollarsToCents } from '../lib/money.js'
import { poolBalance } from '../lib/pool.js'

export default function Shopping() {
  const { household, userId, nameOf } = useAuth()
  const { data, loading, error, reload } = useAsync(() => fetchShopping(household.id), [household.id])
  const [newItem, setNewItem] = useState('')
  const [itemError, setItemError] = useState('')
  const [contribText, setContribText] = useState('')
  const [contribError, setContribError] = useState('')
  const [prices, setPrices] = useState({}) // itemId -> text
  const [fromPool, setFromPool] = useState({}) // itemId -> bool
  const [rowError, setRowError] = useState({}) // itemId -> message
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [openId, setOpenId] = useState(null) // which item's buy panel is open

  if (error) return <div className="alert error">{error}</div>
  if (loading && !data) return <Skeleton rows={3} height={110} />

  const balance = poolBalance(data.ledger)
  const toBuy = data.items.filter((i) => !i.bought)
  const bought = data.items.filter((i) => i.bought).slice(-8).reverse()

  async function addItem(e) {
    e.preventDefault()
    setItemError('')
    setNotice('')
    const name = newItem.trim()
    if (!name) return setItemError('Type an item first, like "Paper towels".')
    if (name.length > 60) return setItemError('Keep the item name under 60 characters.')
    if (toBuy.some((i) => i.name.toLowerCase() === name.toLowerCase())) {
      return setItemError(`"${name}" is already on the list.`)
    }
    try {
      await addShoppingItem({ householdId: household.id, userId, name })
      setNewItem('')
      reload()
    } catch (err) {
      setItemError(err.message)
    }
  }

  async function contribute(e) {
    e.preventDefault()
    setContribError('')
    setNotice('')
    const cents = parseDollarsToCents(contribText)
    if (cents === null) return setContribError('Enter an amount like 20 or 12.50.')
    if (cents <= 0) return setContribError('The amount must be more than $0.')
    if (cents > 1000000) return setContribError('That is over $10,000. Check for a typo.')
    try {
      await contributeToPool({ householdId: household.id, userId, amountCents: cents })
      setContribText('')
      setNotice(`Added ${formatCents(cents)} to the pool (Simulated). No real money moved.`)
      reload()
    } catch (err) {
      setContribError(err.message)
    }
  }

  async function buy(item) {
    setRowError((r) => ({ ...r, [item.id]: '' }))
    setNotice('')
    const cents = parseDollarsToCents(prices[item.id] ?? '')
    if (cents === null || cents <= 0) {
      return setRowError((r) => ({ ...r, [item.id]: 'Enter the price paid, like 8.99.' }))
    }
    if (cents > 1000000) return setRowError((r) => ({ ...r, [item.id]: 'That price is over $10,000. Check for a typo.' }))
    const usePool = fromPool[item.id] ?? true
    if (usePool && cents > balance) {
      return setRowError((r) => ({
        ...r,
        [item.id]: `The pool has ${formatCents(balance)} but this costs ${formatCents(cents)}. Add to the pool or uncheck "Pay from pool".`,
      }))
    }
    setBusy(item.id)
    try {
      await markBought({ householdId: household.id, userId, item, priceCents: cents, fromPool: usePool })
      setOpenId(null)
      setNotice(
        usePool
          ? `Bought ${item.name} for ${formatCents(cents)} from the pool (Simulated).`
          : `Marked ${item.name} as bought for ${formatCents(cents)}. Add it under Expenses if you want to split the cost.`
      )
      reload()
    } catch (err) {
      const message = err.message.startsWith('POOL_TOO_LOW')
        ? 'The pool does not have enough for this. Add to the pool or uncheck "Pay from pool".'
        : err.message
      setRowError((r) => ({ ...r, [item.id]: message }))
      reload()
    } finally {
      setBusy('')
    }
  }

  async function remove(item) {
    try {
      await removeShoppingItem(item.id)
      reload()
    } catch (err) {
      setRowError((r) => ({ ...r, [item.id]: err.message }))
    }
  }

  return (
    <div className="stack">
      <NoticeToast text={notice} />
      <h1>Shopping</h1>

      <div className="card pool-card">
        <div className="row between">
          <h2>Shared pool</h2>
          <span className="badge sim">Simulated</span>
        </div>
        <div className="pool-balance">{formatCents(balance)}</div>
        <form className="stack" onSubmit={contribute}>
          <label>
            Add to the pool
            <input value={contribText} onChange={(e) => setContribText(e.target.value)} inputMode="decimal" placeholder="20.00" />
          </label>
          <button className="btn big" type="submit" style={{ background: 'var(--ink)', color: '#fff', borderColor: 'var(--ink)' }}>
            Contribute
          </button>
        </form>
        {contribError && <div className="alert error">{contribError}</div>}
      </div>

      <div className="section-title">To buy</div>
      <div className="card">
        <form className="row" onSubmit={addItem}>
          <input value={newItem} onChange={(e) => setNewItem(e.target.value)} maxLength={60} placeholder="Add an item" aria-label="New item" />
          <button className="btn primary" type="submit">
            Add
          </button>
        </form>
        {itemError && <div className="alert error">{itemError}</div>}

        {toBuy.length === 0 ? (
          <EmptyState icon={CartIcon} title="The list is empty" hint="Add what the house needs." />
        ) : (
          <div className="list">
            {toBuy.map((item) => {
              const open = openId === item.id
              return (
                <div key={item.id} className="check-item">
                  <div className="check-main">
                    <span className="check-circle" aria-hidden="true">
                      <CheckIcon size={16} />
                    </span>
                    <div className="row-main">
                      <div className="row-title">{item.name}</div>
                      <div className="row-sub who-line" style={{ fontWeight: 500 }}>
                        {item.added_by && <Avatar userId={item.added_by} size={20} />}
                        added by {item.added_by ? nameOf(item.added_by) : 'someone'}
                      </div>
                    </div>
                    <button type="button" className="btn small" aria-expanded={open} onClick={() => setOpenId(open ? null : item.id)}>
                      {open ? 'Close' : 'Buy'}
                    </button>
                  </div>
                  {open && (
                    <div className="buy-panel">
                      <input
                        value={prices[item.id] ?? ''}
                        onChange={(e) => setPrices({ ...prices, [item.id]: e.target.value })}
                        inputMode="decimal"
                        placeholder="Price paid"
                        aria-label={`Price for ${item.name}`}
                      />
                      <label className="check-row">
                        <input
                          type="checkbox"
                          checked={fromPool[item.id] ?? true}
                          onChange={(e) => setFromPool({ ...fromPool, [item.id]: e.target.checked })}
                        />
                        Pay from pool
                      </label>
                      <button type="button" className="btn primary big" disabled={busy === item.id} onClick={() => buy(item)}>
                        Mark bought
                      </button>
                      <button type="button" className="btn ghost danger" onClick={() => remove(item)}>
                        Remove from list
                      </button>
                      {rowError[item.id] && <div className="alert error">{rowError[item.id]}</div>}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="section-title">Pool activity</div>
      <div className="card">
        {data.ledger.length === 0 ? (
          <EmptyState title="Nothing in the pool yet" hint="Add money above to get started." />
        ) : (
          <div className="list">
            {data.ledger.slice(0, 6).map((row) => (
              <div key={row.id} className="row-item" style={{ minHeight: 56 }}>
                {row.user_id ? <Avatar userId={row.user_id} size={36} /> : <span style={{ width: 36 }} />}
                <div className="row-main">
                  <div style={{ fontWeight: 600 }}>{row.note}</div>
                  <div className="row-sub">{row.user_id ? nameOf(row.user_id) : ''}</div>
                </div>
                <span className={`money ${row.amount_cents < 0 ? 'neg' : 'pos'}`}>
                  {row.amount_cents < 0 ? '-' : '+'}
                  {formatCents(Math.abs(row.amount_cents))}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="section-title">Recently bought</div>
      <div className="card">
        {bought.length === 0 ? (
          <EmptyState title="Nothing bought yet" />
        ) : (
          <div className="list">
            {bought.map((item) => (
              <div key={item.id} className="row-item" style={{ minHeight: 56 }}>
                <span className="check-circle done" aria-hidden="true">
                  <CheckIcon size={16} />
                </span>
                <div className="row-main">
                  <div className="row-title" style={{ fontSize: 16 }}>
                    {item.name}
                  </div>
                  <div className="row-sub">
                    {item.bought_by ? nameOf(item.bought_by) : '—'}{' '}
                    {item.paid_from_pool && <span className="badge sim">From pool (Simulated)</span>}
                  </div>
                </div>
                <span className="money">{formatCents(item.price_cents ?? 0)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
