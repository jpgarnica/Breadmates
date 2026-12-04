import { useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import BillsView from '../components/BillsView.jsx'
import ExpenseDetail from '../components/ExpenseDetail.jsx'
import InsightsView from '../components/InsightsView.jsx'
import { BillRow, ExpenseRow, SettleRow, money } from '../components/ActivityRows.jsx'
import { ChevronDownIcon, ListIcon } from '../components/icons.jsx'
import Scroll from '../components/Scroll.jsx'
import { EmptyState, Skeleton } from '../components/ui.jsx'
import { useAuth } from '../lib/auth.jsx'
import { demoToday } from '../lib/demoClock.js'
import { useHousehold } from '../lib/household.jsx'
import { derive } from '../lib/ledger.js'
import { todayISO } from '../lib/bills.js'
import { dayDiff, dayKey, groupLabel } from '../lib/dates.js'
import { ACTIVITY_FILTERS, currentBills, filterRows, isSettled, spendRows } from '../lib/activity.js'
import { monthKeyOf, monthName } from '../lib/insights.js'

const SEGMENTS = [
  { value: 'activity', label: 'Activity' },
  { value: 'bills', label: 'Bills' },
  { value: 'insights', label: 'Insights' },
]
const SHOWN_DAYS = 3 // only used when everything is older than 4 days

export default function Expenses() {
  const { members, userId, nameOf } = useAuth()
  const [params, setParams] = useSearchParams()
  const seg = SEGMENTS.some((s) => s.value === params.get('seg')) ? params.get('seg') : 'activity'
  const { data, loading, error } = useHousehold()
  const location = useLocation()
  const [openId, setOpenId] = useState(location.state?.open ?? null)
  const [showAll, setShowAll] = useState(false)
  const wrap = useRef(null)
  // The frosted fade grows in as the content scrolls under the header (0 at the very top, 1 after 24px).
  const onScroll = (e) => wrap.current?.style.setProperty('--f', String(Math.min(1, e.currentTarget.scrollTop / 24)))
  useEffect(() => {
    wrap.current?.style.setProperty('--f', '0')
  }, [seg])

  const expenses = data?.expenses ?? []
  const shares = data?.shares ?? []
  const disputes = data?.disputes ?? []
  const opened = expenses.find((e) => e.id === openId) ?? null
  const memberIds = members.map((m) => m.user_id)
  const bills = currentBills(data?.bills ?? [])
  // One derivation feeds Activity, the summary tiles, Insights and Home.
  const d = data ? derive({ data, meId: userId, memberIds, today: todayISO() }) : null
  const rows = d?.rows ?? []

  return (
    <>
      <div className="fixed-head">
        <h1 className="v-title">Expenses</h1>
        <div className="v-chips" role="tablist" aria-label="Expenses view">
          {SEGMENTS.map((s) => (
            <button key={s.value} type="button" role="tab" aria-selected={seg === s.value} className={`v-tab ${seg === s.value ? 'on' : ''}`} onClick={() => setParams(s.value === 'activity' ? {} : { seg: s.value }, { replace: true })}>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="scroll-wrap" ref={wrap}>
        <Scroll className="fade under-head" key={seg} onScroll={onScroll}>
          {error && <div className="alert error">{error}</div>}
          {loading && !data && <Skeleton rows={4} height={64} />}
          {data && seg === 'activity' && (
            <Activity d={d} rows={rows} shares={shares} disputes={disputes} userId={userId} nameOf={nameOf} onOpen={setOpenId} onOpenBill={() => setParams({ seg: 'bills' }, { replace: true })} showAll={showAll} setShowAll={setShowAll} />
          )}
          {data && seg === 'bills' && <BillsView bills={bills} />}
          {data && seg === 'insights' && <InsightsView rows={spendRows(rows)} shares={shares} bills={bills} />}
        </Scroll>
        <div className="frost" aria-hidden="true" />
      </div>

      <ExpenseDetail expense={opened} shares={shares} disputes={disputes} onClose={() => setOpenId(null)} />
    </>
  )
}

function Activity({ d, rows: allRows, shares, disputes, userId, nameOf, onOpen, onOpenBill, showAll, setShowAll }) {
  const now = demoToday()
  const key = monthKeyOf(now)
  const { total, mine } = d.month
  const [filter, setFilter] = useState('all') // Owe | All | Owed
  const rows = filterRows(allRows, filter, userId, shares)
  const balances = d.numbers.balances

  const groups = []
  for (const r of rows) {
    const k = dayKey(r.date)
    const last = groups[groups.length - 1]
    if (last && last.key === k) last.items.push(r)
    else groups.push({ key: k, label: groupLabel(r.date), items: [r], settled: r.kind === 'expense' ? isSettled(r.date, now) : dayDiff(r.date, now) > 4 })
  }
  // The last 4 days show first. Everything older (settled expenses and bill history) is behind "Show earlier".
  const recent = groups.filter((g) => !g.settled)
  const visible = showAll ? groups : recent.length ? recent : groups.slice(0, SHOWN_DAYS)
  const hidden = groups.length - visible.length

  return (
    <div className="v-stack gap12">
      <div className="v-tiles">
        <div className="v-tile soft">
          <div className="k">Spent in {monthName(key)}</div>
          <div className="v">{money(total)}</div>
        </div>
        <div className="v-tile dark">
          <div className="k">Your share</div>
          <div className="v">{money(mine)}</div>
        </div>
      </div>

      <OweFilter value={filter} onChange={setFilter} />

      {allRows.length === 0 && (
        <div className="v-soft pad">
          <EmptyState icon={ListIcon} title="No expenses yet" hint="Tap the green + to add the first one." />
        </div>
      )}
      {allRows.length > 0 && rows.length === 0 && <div className="v-nothing">Nothing here</div>}

      {visible.map((g) => {
        const billRows = g.items.filter((r) => r.kind === 'bill')
        const expenseRows = g.items.filter((r) => r.kind !== 'bill')
        return (
          <section key={g.key}>
            <div className="v-label">{g.label}</div>
            {billRows.map((r) => (
              <BillRow key={r.id} row={r} onOpen={onOpenBill} />
            ))}
            {expenseRows.length > 0 && (
              <div className="v-soft rows">
                {expenseRows.map((r) =>
                  r.kind === 'settle' ? (
                    <SettleRow key={r.id} row={r} userId={userId} nameOf={nameOf} />
                  ) : (
                    <ExpenseRow key={r.id} row={r} shares={shares} disputes={disputes} userId={userId} nameOf={nameOf} onOpen={onOpen} now={now} balances={balances} />
                  )
                )}
              </div>
            )}
          </section>
        )
      })}

      {!showAll && hidden > 0 && (
        <div className="center">
          <button type="button" className="v-outline" onClick={() => setShowAll(true)}>
            Show earlier <ChevronDownIcon size={14} strokeWidth={2.4} />
          </button>
        </div>
      )}
    </div>
  )
}

// Owe / All / Owed: a full width track with a white thumb that slides under the selected word.
function OweFilter({ value, onChange }) {
  const idx = ACTIVITY_FILTERS.indexOf(value)
  const names = { owe: 'Owe', all: 'All', owed: 'Owed' }
  return (
    <div className="v-oweseg" role="radiogroup" aria-label="Show">
      <span className="thumb" style={{ transform: `translateX(${idx * 100}%)` }} aria-hidden="true" />
      {ACTIVITY_FILTERS.map((f) => (
        <button key={f} type="button" role="radio" aria-checked={value === f} className={`seg ${f} ${value === f ? 'on' : ''}`} onClick={() => onChange(f)}>
          {names[f]}
        </button>
      ))}
    </div>
  )
}
