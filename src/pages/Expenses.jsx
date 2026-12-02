import { useState } from 'react'
import DonutChart from '../components/DonutChart.jsx'
import ExpenseDetail from '../components/ExpenseDetail.jsx'
import { ListIcon } from '../components/icons.jsx'
import SegmentedToggle from '../components/SegmentedToggle.jsx'
import { CategoryIcon, EmptyState, Skeleton } from '../components/ui.jsx'
import { CATEGORY_COLORS, SOURCE_LABELS, categoryLabel } from '../lib/categories.js'
import { dayKey, friendlyDate } from '../lib/dates.js'
import { fetchLedger, useAsync } from '../lib/data.js'
import { myPositionOnExpense } from '../lib/expenseView.js'
import { categoryTotals, changeVsLast, monthKeyOf, monthTotal, previousMonthKey } from '../lib/insights.js'
import { formatCents } from '../lib/money.js'
import { useAuth } from '../lib/auth.jsx'

const VIEWS = [
  { value: 'activity', label: 'Activity' },
  { value: 'insights', label: 'Insights' },
]

export default function Expenses() {
  const { household, userId, nameOf } = useAuth()
  const { data, loading, error } = useAsync(() => fetchLedger(household.id), [household.id])
  const [view, setView] = useState('activity')
  const [openId, setOpenId] = useState(null)

  const expenses = data?.expenses ?? []
  const shares = data?.shares ?? []
  const disputes = data?.disputes ?? []
  const opened = expenses.find((e) => e.id === openId) ?? null

  return (
    <div className="stack tight">
      <h1 className="page-title">Expenses</h1>
      <SegmentedToggle label="Expenses view" options={VIEWS} value={view} onChange={setView} />

      {error && <div className="alert error">{error}</div>}
      {loading && !data && <Skeleton rows={4} height={64} />}

      {data && view === 'activity' && <Activity expenses={expenses} shares={shares} disputes={disputes} userId={userId} nameOf={nameOf} onOpen={setOpenId} />}
      {data && view === 'insights' && <Insights expenses={expenses} />}

      <ExpenseDetail expense={opened} shares={shares} disputes={disputes} onClose={() => setOpenId(null)} />
    </div>
  )
}

function Activity({ expenses, shares, disputes, userId, nameOf, onOpen }) {
  if (expenses.length === 0) {
    return (
      <div className="card">
        <EmptyState icon={ListIcon} title="No expenses yet" hint="Tap the green + to add the first one." />
      </div>
    )
  }
  // Group by day, newest day first.
  const groups = []
  for (const e of expenses) {
    const key = dayKey(e.created_at)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.items.push(e)
    else groups.push({ key, label: friendlyDate(e.created_at), items: [e] })
  }
  return (
    <div className="stack tight">
      {groups.map((g) => (
        <section key={g.key}>
          <div className="day-label">{g.label}</div>
          <div className="card compact">
            <div className="list">
              {g.items.map((e) => {
                const pos = myPositionOnExpense(e, shares, userId)
                const label = SOURCE_LABELS[e.source]
                return (
                  <button key={e.id} type="button" className="row-item slim row-button" onClick={() => onOpen(e.id)}>
                    <CategoryIcon category={e.category} size={36} />
                    <div className="row-main">
                      <div className="row-title">
                        {e.description}
                        {label && <span className="badge ai tiny">{label}</span>}
                        {disputes.some((d) => d.expense_id === e.id && d.status === 'open') && <span className="badge soon tiny">Disputed</span>}
                      </div>
                      <div className="row-sub">{nameOf(e.paid_by)} paid</div>
                    </div>
                    <div className="row-end">
                      <span className="expense-amount">{formatCents(e.amount_cents)}</span>
                      {pos.kind !== 'none' && (
                        <span className={`pos-line ${pos.kind}`}>{pos.kind === 'owe' ? `you owe ${formatCents(pos.cents)}` : `you're owed ${formatCents(pos.cents)}`}</span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </section>
      ))}
    </div>
  )
}

function Insights({ expenses }) {
  const key = monthKeyOf(new Date())
  const total = monthTotal(expenses, key)
  const rows = categoryTotals(expenses, key)
  const change = changeVsLast(total, monthTotal(expenses, previousMonthKey(key)))
  if (total === 0) {
    return (
      <div className="card">
        <EmptyState icon={ListIcon} title="Nothing spent this month" hint="Add an expense and it will show up here." />
      </div>
    )
  }
  return (
    <div className="card insights">
      <DonutChart items={rows} total={total} caption="this month" />
      {change && <div className={`chip ${change.direction}`}>{change.text}</div>}
      <ul className="legend">
        {rows.map((r) => (
          <li key={r.category}>
            <span className="dot" style={{ background: CATEGORY_COLORS[r.category] ?? CATEGORY_COLORS.other }} />
            <span className="legend-name">{categoryLabel(r.category)}</span>
            <span className="legend-pct muted">{r.pct}%</span>
            <span className="money">{formatCents(r.cents)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
