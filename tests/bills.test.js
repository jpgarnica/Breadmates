import test from 'node:test'
import assert from 'node:assert/strict'
import { addDays, addMonths, billStatus, followingDueDate, isValidISODate, needsAttention } from '../src/lib/bills.js'
import { buildICS, escapeText, foldLine } from '../src/lib/ics.js'

test('addMonths keeps the day, clamps short months, and crosses years', () => {
  assert.equal(addMonths('2026-01-15', 1), '2026-02-15')
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28')
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29')
  assert.equal(addMonths('2026-12-05', 1), '2027-01-05')
  assert.equal(addMonths('2026-03-31', -1), '2026-02-28')
})

test('addDays and followingDueDate', () => {
  assert.equal(addDays('2026-12-28', 7), '2027-01-04')
  assert.equal(followingDueDate('2026-12-01', 'weekly'), '2026-12-08')
  assert.equal(followingDueDate('2026-12-01', 'monthly'), '2027-01-01')
  assert.equal(followingDueDate('2026-12-01', 'none'), null)
})

test('isValidISODate rejects impossible dates', () => {
  assert.equal(isValidISODate('2026-12-01'), true)
  assert.equal(isValidISODate('2026-02-30'), false)
  assert.equal(isValidISODate('12/01/2026'), false)
  assert.equal(isValidISODate(''), false)
})

test('bill status: overdue, due soon, upcoming', () => {
  const today = '2026-12-01'
  assert.equal(billStatus('2026-11-30', today).state, 'overdue')
  assert.equal(billStatus('2026-11-30', today).label, 'Overdue by 1 day')
  assert.equal(billStatus('2026-11-20', today).label, 'Overdue by 11 days')
  assert.equal(billStatus('2026-12-01', today).label, 'Due today')
  assert.equal(billStatus('2026-12-04', today).state, 'due-soon')
  assert.equal(billStatus('2026-12-05', today).state, 'upcoming')
  assert.equal(needsAttention('2026-12-03', today), true)
  assert.equal(needsAttention('2026-12-20', today), false)
})

test('escapeText handles ICS special characters', () => {
  assert.equal(escapeText('a, b; c\\d\ne'), 'a\\, b\\; c\\\\d\\ne')
})

test('foldLine keeps every physical line within 75 octets', () => {
  const long = 'DESCRIPTION:' + 'é'.repeat(120) + ' end'
  const folded = foldLine(long)
  const encoder = new TextEncoder()
  for (const physical of folded.split('\r\n')) assert.ok(encoder.encode(physical).length <= 75, physical)
  // Unfolding (remove CRLF + one space) restores the original line.
  assert.equal(folded.replace(/\r\n /g, ''), long)
})

const NOW = new Date('2026-12-01T15:30:45.123Z')
const bills = [
  { id: 'b1', name: 'Rent', amount_cents: 300000, due_date: '2026-12-03', recurrence: 'monthly' },
  { id: 'b2', name: 'Water, sewer; trash', amount_cents: 4820, due_date: '2026-12-10', recurrence: 'weekly' },
  { id: 'b3', name: 'One-off repair', amount_cents: 15000, due_date: '2026-12-20', recurrence: 'none' },
]

test('ICS file structure is valid', () => {
  const ics = buildICS(bills, NOW)
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'))
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
  assert.ok(!/[^\r]\n/.test(ics), 'every line break must be CRLF')
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, 3)
  assert.equal((ics.match(/END:VEVENT/g) ?? []).length, 3)
  assert.equal((ics.match(/BEGIN:VALARM/g) ?? []).length, 3)
  assert.ok(ics.includes('DTSTAMP:20261201T153045Z'))
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261203'))
  assert.ok(ics.includes('DTEND;VALUE=DATE:20261204'))
  assert.ok(ics.includes('UID:b1@roomsplit.local'))
  assert.ok(ics.includes('TRIGGER:-P1D'))
})

test('ICS recurrence rules match each bill', () => {
  const ics = buildICS(bills, NOW)
  const events = ics.split('BEGIN:VEVENT').slice(1)
  assert.ok(events[0].includes('RRULE:FREQ=MONTHLY'))
  assert.ok(events[1].includes('RRULE:FREQ=WEEKLY'))
  assert.ok(!events[2].includes('RRULE'))
})

test('ICS escapes commas and semicolons in names', () => {
  const ics = buildICS(bills, NOW).replace(/\r\n /g, '')
  assert.ok(ics.includes('SUMMARY:Water\\, sewer\\; trash due (\\$48.20)'.replace('\\$', '$')))
})

test('ICS with no bills is still a valid calendar', () => {
  const ics = buildICS([], NOW)
  assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('END:VCALENDAR'))
  assert.ok(!ics.includes('VEVENT'))
})

import { billShares, paidSummary } from '../src/lib/bills.js'

test('billShares splits a bill into cents that add up exactly', () => {
  const shares = billShares(10000, ['a', 'b', 'c'])
  assert.equal(Object.values(shares).reduce((x, y) => x + y, 0), 10000)
  assert.deepEqual(Object.values(shares).sort(), [3333, 3333, 3334])
  assert.equal(billShares(300000, ['a', 'b', 'c', 'd', 'e']).a, 60000)
})

test('paidSummary counts only current roommates', () => {
  const s = paidSummary(['a', 'b', 'gone'], ['a', 'b', 'c', 'd', 'e'])
  assert.equal(s.text, '2 of 5 paid')
  assert.equal(s.paidIds.has('a'), true)
  assert.equal(paidSummary(undefined, ['a']).text, '0 of 1 paid')
})
