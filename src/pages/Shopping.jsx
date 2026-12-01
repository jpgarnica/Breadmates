import { useState } from 'react'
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

  if (error) return <div className="alert error">{error}</div>
  if (loading && !data) return <div className="muted">Loading…</div>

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
      <h1>Shopping</h1>
      {notice && <div className="alert ok">{notice}</div>}

      <div className="grid2">
        <div className="card stack">
          <div className="row between">
            <h2 style={{ margin: 0 }}>Shared pool</h2>
            <span className="badge sim">Simulated</span>
          </div>
          <div className="money" style={{ fontSize: '2.2rem' }}>{formatCents(balance)}</div>
          <form className="row wrap" onSubmit={contribute}>
            <label>
              Add to the pool
              <input value={contribText} onChange={(e) => setContribText(e.target.value)} inputMode="decimal" placeholder="20.00" style={{ width: '8rem' }} />
            </label>
            <button className="btn primary" type="submit" style={{ alignSelf: 'flex-end' }}>
              Contribute
            </button>
          </form>
          {contribError && <div className="alert error">{contribError}</div>}
          <div>
            <strong>Recent activity</strong>
            {data.ledger.length === 0 ? (
              <div className="empty">Nothing in the pool yet.</div>
            ) : (
              <table>
                <tbody>
                  {data.ledger.slice(0, 6).map((row) => (
                    <tr key={row.id}>
                      <td>
                        {row.user_id ? nameOf(row.user_id) : '—'}: {row.note}
                      </td>
                      <td className={`num money ${row.amount_cents < 0 ? 'neg' : 'pos'}`}>
                        {row.amount_cents < 0 ? '-' : '+'}
                        {formatCents(Math.abs(row.amount_cents))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card stack">
          <h2 style={{ margin: 0 }}>To buy</h2>
          <form className="row wrap" onSubmit={addItem}>
            <input
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              maxLength={60}
              placeholder="Add an item"
              aria-label="New item"
              style={{ flex: 1, minWidth: '10rem' }}
            />
            <button className="btn primary" type="submit">
              Add
            </button>
          </form>
          {itemError && <div className="alert error">{itemError}</div>}

          {toBuy.length === 0 ? (
            <div className="empty">The list is empty. Add what the house needs.</div>
          ) : (
            <div className="stack">
              {toBuy.map((item) => (
                <div key={item.id} className="item-card" style={{ cursor: 'default' }}>
                  <div className="row between">
                    <strong>{item.name}</strong>
                    <span className="muted">added by {item.added_by ? nameOf(item.added_by) : 'someone'}</span>
                  </div>
                  <div className="row wrap">
                    <input
                      value={prices[item.id] ?? ''}
                      onChange={(e) => setPrices({ ...prices, [item.id]: e.target.value })}
                      inputMode="decimal"
                      placeholder="Price paid"
                      aria-label={`Price for ${item.name}`}
                      style={{ width: '8rem' }}
                    />
                    <label className="row" style={{ fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={fromPool[item.id] ?? true}
                        onChange={(e) => setFromPool({ ...fromPool, [item.id]: e.target.checked })}
                      />
                      Pay from pool
                    </label>
                    <button className="btn small primary" disabled={busy === item.id} onClick={() => buy(item)}>
                      Mark bought
                    </button>
                    <button className="btn small danger" onClick={() => remove(item)}>
                      Remove
                    </button>
                  </div>
                  {rowError[item.id] && <div className="alert error">{rowError[item.id]}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h2>Recently bought</h2>
        {bought.length === 0 ? (
          <div className="empty">Nothing bought yet.</div>
        ) : (
          <table>
            <tbody>
              {bought.map((item) => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>
                    {item.bought_by ? nameOf(item.bought_by) : '—'}{' '}
                    {item.paid_from_pool && <span className="badge sim">From pool (Simulated)</span>}
                  </td>
                  <td className="num money">{formatCents(item.price_cents ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
