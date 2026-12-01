import { useState } from 'react'
import ExpenseForm from '../components/ExpenseForm.jsx'
import { SOURCE_LABELS } from '../lib/categories.js'
import { addExpense, fetchLedger, useAsync } from '../lib/data.js'
import { formatCents } from '../lib/money.js'
import { useAuth } from '../lib/auth.jsx'

export default function Expenses() {
  const { household, members, userId, nameOf } = useAuth()
  const { data, loading, error, reload } = useAsync(() => fetchLedger(household.id), [household.id])
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')

  async function save(payload) {
    await addExpense({ householdId: household.id, userId, source: 'manual', ...payload })
    setAdding(false)
    setNotice(`Saved "${payload.description}" for ${formatCents(payload.amountCents)}.`)
    reload()
  }

  const sharesFor = (expenseId) => (data?.shares ?? []).filter((s) => s.expense_id === expenseId)

  return (
    <div className="stack">
      <div className="row between">
        <h1>Expenses</h1>
        {!adding && (
          <button className="btn primary" onClick={() => setAdding(true)}>
            Add expense
          </button>
        )}
      </div>

      {notice && <div className="alert ok">{notice}</div>}

      {adding && (
        <div className="card">
          <h2>New expense</h2>
          <ExpenseForm members={members} meId={userId} onSave={save} onCancel={() => setAdding(false)} />
        </div>
      )}

      {error && <div className="alert error">{error}</div>}
      {loading && !data && <div className="muted">Loading expenses…</div>}

      {data && (
        <div className="card">
          {data.expenses.length === 0 ? (
            <div className="empty">No expenses yet. Add the first one above.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>What</th>
                  <th>Paid by</th>
                  <th>Split between</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.expenses.map((e) => {
                  const label = SOURCE_LABELS[e.source]
                  const people = [...new Set(sharesFor(e.id).map((s) => nameOf(s.user_id)))]
                  return (
                    <tr key={e.id}>
                      <td>{new Date(e.created_at).toLocaleDateString()}</td>
                      <td>
                        {e.description} <span className="badge">{e.category}</span>{' '}
                        {label && <span className="badge ai">{label}</span>}
                      </td>
                      <td>{nameOf(e.paid_by)}</td>
                      <td>{people.join(', ')}</td>
                      <td className="num money">{formatCents(e.amount_cents)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
