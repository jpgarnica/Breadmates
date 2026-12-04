// The ONE place the app gets "today" from. For the class demo, today is Monday November 30, 2026.
//   - VITE_DEMO_TODAY=YYYY-MM-DD uses that date instead.
//   - VITE_DEMO_TODAY=real uses the real clock.
//   - Not set: 2026-11-30.
// Works in the browser (Vite) and in Node scripts (the seed and the tests).
export const DEMO_TODAY_ISO = '2026-11-30'

function readSetting() {
  try {
    const v = import.meta.env?.VITE_DEMO_TODAY
    if (v !== undefined) return String(v)
  } catch {
    // not running under Vite
  }
  return typeof process !== 'undefined' ? (process.env?.VITE_DEMO_TODAY ?? '') : ''
}

// A Date at local noon on the demo day. Noon keeps "which day is it" safe from time zone and daylight saving shifts.
export function demoToday() {
  const setting = readSetting().trim()
  if (setting.toLowerCase() === 'real') return new Date()
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(setting) ? setting : DEMO_TODAY_ISO
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0, 0)
}

// An ISO timestamp for a record created right now in the demo: the demo date with the real time of day.
// Every new expense, payment, poll, message and shopping item uses this, so it is dated on the demo day.
export function demoStamp() {
  const base = demoToday()
  const t = new Date()
  base.setHours(t.getHours(), t.getMinutes(), t.getSeconds(), t.getMilliseconds())
  return base.toISOString()
}
