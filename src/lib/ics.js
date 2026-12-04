import { demoToday } from './demoClock.js'
// Builds an iCalendar (RFC 5545) file by hand. Works with Apple Calendar and Google Calendar import.
// bills: [{ id, name, amount_cents, due_date, recurrence }]
import { addDays } from './bills.js'
import { formatCents } from './money.js'

const CRLF = '\r\n'

// Escape text values: backslash, semicolon, comma and newlines.
export const escapeText = (text) =>
  String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')

// Lines must be 75 octets or fewer. Longer lines are folded onto continuation lines that start with a space.
export function foldLine(line) {
  const encoder = new TextEncoder()
  const out = []
  let current = ''
  let bytes = 0
  for (const ch of line) {
    const size = encoder.encode(ch).length
    const limit = out.length === 0 ? 75 : 74 // continuation lines lose one octet to the leading space
    if (bytes + size > limit) {
      out.push(current)
      current = ''
      bytes = 0
    }
    current += ch
    bytes += size
  }
  out.push(current)
  return out.map((l, i) => (i === 0 ? l : ' ' + l)).join(CRLF)
}

const compactDate = (iso) => iso.replace(/-/g, '')

export function utcStamp(now) {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

export function buildEvent(bill, now) {
  const rrule = bill.recurrence === 'weekly' ? 'RRULE:FREQ=WEEKLY' : bill.recurrence === 'monthly' ? 'RRULE:FREQ=MONTHLY' : null
  const lines = [
    'BEGIN:VEVENT',
    `UID:${bill.id}@roomsplit.local`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART;VALUE=DATE:${compactDate(bill.due_date)}`,
    `DTEND;VALUE=DATE:${compactDate(addDays(bill.due_date, 1))}`,
    `SUMMARY:${escapeText(`${bill.name} due (${formatCents(bill.amount_cents)})`)}`,
    `DESCRIPTION:${escapeText(`Household bill: ${bill.name}, ${formatCents(bill.amount_cents)} total, split between roommates.`)}`,
  ]
  if (rrule) lines.push(rrule)
  lines.push(
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(`${bill.name} is due tomorrow`)}`,
    'END:VALARM',
    'END:VEVENT'
  )
  return lines
}

export function buildICS(bills, now = demoToday()) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RoomSplit//Class Prototype//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  for (const bill of bills) lines.push(...buildEvent(bill, now))
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join(CRLF) + CRLF
}
