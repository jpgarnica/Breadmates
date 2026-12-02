import { CATEGORY_COLORS } from '../lib/categories.js'
import { formatCents } from '../lib/money.js'
import { donutSlices } from '../lib/insights.js'

const SIZE = 200
const R = 76
const STROKE = 26
const C = 2 * Math.PI * R

// A donut drawn with plain SVG. items: [{ category, cents }]. The total shows in the middle.
export default function DonutChart({ items, total, caption }) {
  const slices = donutSlices(items, C, 3)
  return (
    <div className="donut" role="img" aria-label={`${caption}: ${formatCents(total)} in total`}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="#eef0f2" strokeWidth={STROKE} />
        <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
          {slices.map((s) => (
            <circle
              key={s.category}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={CATEGORY_COLORS[s.category] ?? CATEGORY_COLORS.other}
              strokeWidth={STROKE}
              strokeDasharray={`${s.dash} ${s.rest}`}
              strokeDashoffset={s.offset}
            />
          ))}
        </g>
      </svg>
      <div className="donut-center">
        <span className="donut-total">{formatCents(total)}</span>
        <span className="muted small-text">{caption}</span>
      </div>
    </div>
  )
}
