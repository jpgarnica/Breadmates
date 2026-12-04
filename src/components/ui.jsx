// Small shared UI pieces: skeletons, empty states, avatar stacks and category icons.
import Avatar from './Avatar.jsx'
import { BagIcon, BoltIcon, ForkIcon, HomeIcon, SprayIcon, TagIcon, WifiIcon } from './icons.jsx'

// Gray pulsing blocks shown while data loads.
export function Skeleton({ rows = 3, height = 64 }) {
  return (
    <div className="skel-list" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skel" style={{ height }} />
      ))}
    </div>
  )
}

// Friendly message when a list is empty. `action` is an optional button.
export function EmptyState({ icon: Icon, title, hint, action }) {
  return (
    <div className="empty-state">
      {Icon && (
        <span className="empty-icon">
          <Icon size={28} />
        </span>
      )}
      <strong>{title}</strong>
      {hint && <span className="muted">{hint}</span>}
      {action}
    </div>
  )
}

// Overlapping avatars. Shows up to `max`, then "+N".
export function AvatarStack({ names, size = 28, max = 4 }) {
  const shown = names.slice(0, max)
  const extra = names.length - shown.length
  return (
    <span className="avatar-stack" aria-label={`With ${names.join(', ')}`}>
      {shown.map((n) => (
        <Avatar key={n} name={n} size={size} ring />
      ))}
      {extra > 0 && (
        <span className="avatar more" style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}>
          +{extra}
        </span>
      )}
    </span>
  )
}

const CATEGORY_ICONS = {
  groceries: BagIcon,
  utilities: BoltIcon, // Electric, Water and other utilities
  internet: WifiIcon,
  rent: HomeIcon,
  dining: ForkIcon,
  household: SprayIcon,
  other: TagIcon,
}

// Round white icon for an expense category.
export function CategoryIcon({ category, size = 40 }) {
  const Icon = CATEGORY_ICONS[category] ?? TagIcon
  return (
    <span className="v-cat" style={{ width: size, height: size }} title={category}>
      <Icon size={Math.round(size * 0.45)} />
    </span>
  )
}
// Money with a text label so color is never the only signal: "you owe $5.00" / "owes you $5.00".
export function Amount({ cents, format, positiveLabel, negativeLabel, className = '' }) {
  const label = cents > 0 ? positiveLabel : cents < 0 ? negativeLabel : ''
  return (
    <span className={`amount ${cents > 0 ? 'pos' : cents < 0 ? 'neg' : ''} ${className}`}>
      {label && <small>{label}</small>}
      <b>{format(Math.abs(cents))}</b>
    </span>
  )
}
