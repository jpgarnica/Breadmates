import { ROOMMATES } from '../lib/roommates.js'
import { useAuth } from '../lib/auth.jsx'

// Avatar gradients (135deg) from the approved design, by roommate name. Anyone else gets a gradient made from their name.
const GRADIENTS = {
  abdullah: ['#D79A4B', '#A0621C'],
  anthony: ['#A678F5', '#7C3AED'],
  juan: ['#5B7BFF', '#2F4FD6'],
  maaz: ['#E0558A', '#B0245C'],
  rania: ['#5BB4D6', '#2E7391'],
}
const SPARE = [['#5BD6A0', '#1F8F63'], ['#F2866B', '#C2452B'], ['#8E9BF5', '#4B57C9'], ['#E5B93C', '#A87A0E']]

export function gradientFor(name) {
  const key = String(name ?? '').trim().toLowerCase()
  const pair = GRADIENTS[key] ?? (() => {
    let h = 0
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    return SPARE[h % SPARE.length]
  })()
  return `linear-gradient(135deg, ${pair[0]}, ${pair[1]})`
}

// "Ab" and "An" so the two A names can be told apart, like the design. Everyone else gets one letter.
export function initialsOf(name) {
  const clean = String(name ?? '').trim()
  if (!clean) return '?'
  const first = clean.split(/\s+/)[0]
  const twoLetter = ROOMMATES.filter((n) => n[0].toLowerCase() === first[0].toLowerCase()).length > 1
  return twoLetter ? first[0].toUpperCase() + first[1]?.toLowerCase() : first[0].toUpperCase()
}

// <Avatar name="Maaz" /> or <Avatar userId="..." />. ring: 'white' (on light) or 'dark' (on the green card).
export default function Avatar({ name, userId, size = 40, ring = false, faded = false, style }) {
  const { nameOf } = useAuth()
  const label = String(name ?? (userId ? nameOf(userId) : '') ?? '').trim() || '?'
  const ringStyle = ring === 'dark' ? { border: '2px solid #0A4A2E' } : ring ? { border: '2px solid #fff' } : null
  return (
    <span
      className={`avatar ${faded ? 'faded' : ''}`}
      style={{ width: size, height: size, background: gradientFor(label), fontSize: Math.max(9, Math.round(size * (size <= 28 ? 0.35 : 0.34))), ...ringStyle, ...style }}
      aria-hidden="true"
      title={label}
    >
      {initialsOf(label)}
    </span>
  )
}

// Overlapping avatars (8px overlap). Used on cards.
export function AvatarRow({ names, size = 26, ring = 'white', max = 5 }) {
  return (
    <span className="avatar-row">
      {names.slice(0, max).map((n, i) => (
        <Avatar key={n + i} name={n} size={size} ring={ring} style={{ marginLeft: i ? -8 : 0 }} />
      ))}
    </span>
  )
}
