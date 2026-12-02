import { ROOMMATES } from '../lib/roommates.js'
import { useAuth } from '../lib/auth.jsx'

// Avatar colors, dark enough for white initials. Green is left out on purpose: green means "money owed to you" in this app.
const COLORS = ['#2f55d4', '#7c3aed', '#0e7490', '#be185d', '#a15c00', '#4338ca', '#475569', '#9a3412']

// The same person always gets the same color, in the login screen and everywhere in the app.
function colorFor(name) {
  const i = ROOMMATES.findIndex((n) => n.toLowerCase() === String(name).toLowerCase())
  if (i >= 0) return COLORS[i % COLORS.length]
  let h = 0
  for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}

export function initialsOf(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0][0].toUpperCase()
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}

// <Avatar name="Maya" /> or <Avatar userId="..." /> (looks the name up from the household).
// Decorative: the person's name is always written next to it (or on the button that holds it), so screen readers skip it.
export default function Avatar({ name, userId, size = 40, ring = false }) {
  const { nameOf } = useAuth()
  const label = String(name ?? (userId ? nameOf(userId) : '') ?? '').trim() || '?'
  return (
    <span
      className={`avatar ${ring ? 'ring' : ''}`}
      style={{ width: size, height: size, background: colorFor(label), fontSize: Math.round(size * 0.42) }}
      aria-hidden="true"
      title={label}
    >
      {initialsOf(label)}
    </span>
  )
}
