import { useState } from 'react'
import Avatar from '../components/Avatar.jsx'
import ConfirmSheet from '../components/ConfirmSheet.jsx'
import ExpenseForm from '../components/ExpenseForm.jsx'
import { CartIcon, CheckIcon, TrashIcon } from '../components/icons.jsx'
import Sheet from '../components/Sheet.jsx'
import { useToast } from '../components/Toast.jsx'
import { EmptyState, Skeleton } from '../components/ui.jsx'
import { useAuth } from '../lib/auth.jsx'
import { guessCategory } from '../lib/categories.js'
import { addShoppingItem, convertItemToExpense, fetchShopping, removeShoppingItem, setItemBought, useAsync } from '../lib/data.js'
import { formatCents } from '../lib/money.js'

export default function Shopping() {
  const { household, members, userId, nameOf } = useAuth()
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(() => fetchShopping(household.id), [household.id])
  const [newItem, setNewItem] = useState('')
  const [itemError, setItemError] = useState('')
  const [deleting, setDeleting] = useState(null) // the item waiting for a delete confirmation
  const [converting, setConverting] = useState(null) // the bought item being turned into an expense

  if (error) return <div className="alert error">{error}</div>
  if (loading && !data) return <Skeleton rows={3} height={80} />

  const toBuy = data.items.filter((i) => !i.bought)
  const bought = data.items.filter((i) => i.bought).slice(-8).reverse()

  async function addItem(e) {
    e.preventDefault()
    setItemError('')
    const name = newItem.trim()
    if (!name) return setItemError('Type an item first, like "Paper towels".')
    if (name.length > 60) return setItemError('Keep the item name under 60 characters.')
    if (toBuy.some((i) => i.name.toLowerCase() === name.toLowerCase())) return setItemError(`"${name}" is already on the list.`)
    try {
      await addShoppingItem({ householdId: household.id, userId, name })
      setNewItem('')
      reload()
    } catch (err) {
      setItemError(err.message)
    }
  }

  async function check(item, value) {
    try {
      await setItemBought(item, value, userId)
      reload()
    } catch (err) {
      toast.show(err.message, 'error')
    }
  }

  async function remove(item) {
    setDeleting(null)
    try {
      await removeShoppingItem(item.id)
      reload()
    } catch (err) {
      toast.show(err.message, 'error')
    }
  }

  async function convert(payload) {
    await convertItemToExpense({ householdId: household.id, userId, item: converting, ...payload })
    toast.show(`Added "${payload.description}" as an expense for ${formatCents(payload.amountCents)}.`)
    setConverting(null)
    reload()
  }

  return (
    <div className="stack tight">
      <h1 className="page-title">Shopping</h1>

      <div className="card compact">
        <form className="row" onSubmit={addItem}>
          <input value={newItem} onChange={(e) => setNewItem(e.target.value)} maxLength={60} placeholder="Add an item" aria-label="New item" />
          <button className="btn primary" type="submit">
            Add
          </button>
        </form>
        {itemError && <div className="alert error">{itemError}</div>}
      </div>

      <div className="section-title">To buy</div>
      <div className="card compact">
        {toBuy.length === 0 ? (
          <EmptyState icon={CartIcon} title="The list is empty" hint="Add what the house needs." />
        ) : (
          <div className="list">
            {toBuy.map((item) => (
              <div key={item.id} className="row-item slim">
                <button type="button" className="check-circle tap" role="checkbox" aria-checked="false" aria-label={`Mark ${item.name} as bought`} onClick={() => check(item, true)}>
                  <CheckIcon size={16} />
                </button>
                <div className="row-main">
                  <div className="row-title">{item.name}</div>
                  <div className="row-sub who-line" style={{ fontWeight: 500 }}>
                    {item.added_by && <Avatar userId={item.added_by} size={18} />}
                    added by {item.added_by ? nameOf(item.added_by) : 'someone'}
                  </div>
                </div>
                <button type="button" className="icon-btn" aria-label={`Remove ${item.name}`} onClick={() => setDeleting(item)}>
                  <TrashIcon size={20} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="section-title">Bought</div>
      <div className="card compact">
        {bought.length === 0 ? (
          <div className="muted">Check items off as you buy them.</div>
        ) : (
          <div className="list">
            {bought.map((item) => (
              <div key={item.id} className="row-item slim">
                <button
                  type="button"
                  className="check-circle done tap"
                  role="checkbox"
                  aria-checked="true"
                  aria-label={`Put ${item.name} back on the list`}
                  disabled={Boolean(item.expense_id)}
                  onClick={() => check(item, false)}
                >
                  <CheckIcon size={16} />
                </button>
                <div className="row-main">
                  <div className="row-title">{item.name}</div>
                  <div className="row-sub">
                    {item.bought_by ? `${nameOf(item.bought_by)} bought it` : 'Bought'}
                    {item.price_cents ? ` · ${formatCents(item.price_cents)}` : ''}
                  </div>
                </div>
                {item.expense_id ? (
                  <span className="badge ai">Expense added</span>
                ) : (
                  <button type="button" className="btn small" onClick={() => setConverting(item)}>
                    Add as expense
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmSheet target={deleting} title="Delete this item?" body={deleting ? `"${deleting.name}" will be removed from the list.` : ''} onConfirm={remove} onCancel={() => setDeleting(null)} />

      <Sheet open={Boolean(converting)} onClose={() => setConverting(null)} label="Add as expense" tall>
        {converting && (
          <div className="stack">
            <h2 className="sheet-title">Add as expense</h2>
            <ExpenseForm
              members={members}
              meId={userId}
              initial={{ description: converting.name, paidBy: converting.bought_by ?? userId, category: guessCategory(converting.name) === 'other' ? 'household' : guessCategory(converting.name), amountText: converting.price_cents ? (converting.price_cents / 100).toFixed(2) : '' }}
              submitLabel="Save expense"
              onSave={convert}
              onCancel={() => setConverting(null)}
            />
          </div>
        )}
      </Sheet>
    </div>
  )
}
