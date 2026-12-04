import { useLayoutEffect, useState } from 'react'
import { ChevronIcon, ChevronLeftIcon } from './icons.jsx'
import { EmptyState } from './ui.jsx'
import { useAuth } from '../lib/auth.jsx'
import { demoToday } from '../lib/demoClock.js'
import { monthRange, monthSummary } from '../lib/activity.js'
import { billShares, todayISO } from '../lib/bills.js'
import { friendlyMonthDay } from '../lib/dates.js'
import { fitFontSize } from '../lib/fitText.js'
import { billState, calendarMonthFor, calendarWeeks, donutSlices, monthKeyOf, monthName, nextMonthKey, previousMonthKey } from '../lib/insights.js'

const whole = (cents) => `$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` // exact cents, so it matches every other screen

// Category names and colors from the approved design. "dining" reads as Eating out and "other" as Fun.
const CATS = {
  groceries: { label: 'Groceries', color: '#5DEB8B' },
  dining: { label: 'Eating out', color: '#FFB066' },
  household: { label: 'Household', color: '#7FB0FF' },
  utilities: { label: 'Utilities', color: '#B794FF' },
  other: { label: 'Fun', color: '#FF8FB8' },
  rent: { label: 'Rent', color: '#F5D060' },
  internet: { label: 'Internet', color: '#4FD1C5' },
}
const catOf = (c) => CATS[c] ?? { label: c, color: '#C8D0CB' }

// The donut: 150px across, a 20px ring, so the hole is 110px wide.
const R = 65
const STROKE = 20
const C = 2 * Math.PI * R
const MAX_TEXT_WIDTH = 82 // 110px hole minus 14px of air on each side

let canvas
function measure(text, px) {
  canvas = canvas || document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  ctx.font = `800 ${px}px "Plus Jakarta Sans", system-ui, sans-serif`
  return ctx.measureText(text).width
}

export default function InsightsView({ rows, shares, bills }) {
  const { userId, members } = useAuth()
  const now = demoToday()
  const thisMonth = monthKeyOf(now)
  const range = monthRange(rows)
  const [key, setKey] = useState(thisMonth) // opens on the demo month (November). The arrows go back to October and September.
  const memberIds = members.map((m) => m.user_id)
  // The same function feeds Activity, so the totals here always match what Activity shows.
  const { total, mine, categories } = monthSummary(rows, shares, userId, memberIds, key)
  const slices = donutSlices(categories, C, 3)
  const totalText = whole(total)
  const [fontPx, setFontPx] = useState(22)
  useLayoutEffect(() => {
    setFontPx(fitFontSize({ text: totalText, measure, maxWidth: MAX_TEXT_WIDTH }))
  }, [totalText])

  const today = todayISO()
  const cal = calendarMonthFor(bills, now)
  const calKey = `${cal.year}-${String(cal.month).padStart(2, '0')}`
  const weeks = calendarWeeks(cal.year, cal.month)
  const stateByDay = {}
  for (const b of bills) stateByDay[b.due_date] = billState({ bill: b, userId, today })
  const listed = [...bills].sort((a, b) => a.due_date.localeCompare(b.due_date))
  const TAG = { overdue: 'Overdue', paid: 'Paid', upcoming: 'Upcoming' }

  return (
    <div className="v-stack gap12">
      <div className="v-hero insight-hero">
        <div className="between">
          <div className="mname">{monthName(key)}</div>
          <div className="arrows">
            <button type="button" className="arrow" aria-label="Previous month" disabled={!range || key <= range.first} onClick={() => setKey(previousMonthKey(key))}>
              <ChevronLeftIcon size={14} strokeWidth={2.6} />
            </button>
            <button type="button" className="arrow" aria-label="Next month" disabled={!range || key >= range.last} onClick={() => setKey(nextMonthKey(key))}>
              <ChevronIcon size={14} strokeWidth={2.6} />
            </button>
          </div>
        </div>
        <div className="donut-row">
          <div className="donut4" role="img" aria-label={`${totalText} spent in ${monthName(key)}`}>
            <svg width="150" height="150" viewBox="0 0 150 150" aria-hidden="true">
              {total === 0 && <circle cx="75" cy="75" r={R} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={STROKE} />}
              <g transform="rotate(-90 75 75)">
                {slices.map((s) => (
                  <circle key={s.category} cx="75" cy="75" r={R} fill="none" stroke={catOf(s.category).color} strokeWidth={STROKE} strokeDasharray={`${s.dash} ${s.rest}`} strokeDashoffset={s.offset} />
                ))}
              </g>
            </svg>
            <div className="mid">
              <div className="t" style={{ fontSize: fontPx }}>
                {totalText}
              </div>
              <div className="s">in {monthName(key)}</div>
            </div>
          </div>
          <div className="share-only">
            <div className="k">Your share</div>
            <div className="v">{whole(mine)}</div>
          </div>
        </div>
      </div>

      <div className="v-soft cat-card">
        <div className="between mb2">
          <div className="h">By category</div>
          <span className="vs">VS LAST MONTH</span>
        </div>
        {categories.length === 0 && <EmptyState title={`Nothing spent in ${monthName(key)}`} hint="Use the arrows to look at another month." />}
        {categories.map((r) => (
          <div key={r.category} className="cat-row">
            <span className="cat-dot" style={{ background: catOf(r.category).color }} />
            <span className="grow nm">{catOf(r.category).label}</span>
            <span className="amt">{whole(r.cents)}</span>
            <span className={`pct ${r.change === null ? 'none' : r.change > 0 ? 'up' : 'down'}`}>{r.change === null ? 'new' : `${r.change > 0 ? '+' : ''}${r.change}%`}</span>
          </div>
        ))}
      </div>

      <div className="v-soft cal-card">
        <div className="between cal-head">
          <div className="h">{monthName(calKey)}</div>
          <div className="cal-legend">
            <span><i style={{ background: '#0E8A4A' }} />Paid</span>
            <span><i style={{ background: '#2F6BDB' }} />Upcoming</span>
            <span><i style={{ background: '#D32F23' }} />Overdue</span>
          </div>
        </div>
        <div className="dow">
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <div key={i}>{d}</div>
          ))}
        </div>
        <div className="grid7">
          {weeks.flat().map((c) => {
            const st = stateByDay[c.iso]
            const isToday = c.iso === today
            return (
              <div key={c.iso} className="cell">
                {st ? (
                  <span className={`cal-day ${st}`}>{c.day}</span>
                ) : isToday ? (
                  <span className="cal-day today">{c.day}</span>
                ) : (
                  <span className={`plain ${c.inMonth ? '' : 'dim'}`}>{c.day}</span>
                )}
              </div>
            )
          })}
        </div>
        <div className="bill-list">
          {listed.map((b) => {
            const st = billState({ bill: b, userId, today })
            return (
              <div key={b.id} className="bl-row">
                <div className="bl-who">
                  <div className="n">{b.name}</div>
                  <div className="d">{friendlyMonthDay(b.due_date)}</div>
                </div>
                <span className={`tag ${st}`}>{TAG[st]}</span>
                <span className="grow" />
                <span className="amt">{whole(billShares(b.amount_cents, memberIds)[userId] ?? 0)}</span>
              </div>
            )
          })}
          {listed.length === 0 && <div className="muted small-text pad8">No bills yet.</div>}
        </div>
      </div>
    </div>
  )
}
