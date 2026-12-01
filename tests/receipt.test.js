import test from 'node:test'
import assert from 'node:assert/strict'
import { allocateProportionally, computeReceiptShares, SAMPLE_RECEIPT, sumItems, validateReceipt } from '../src/lib/receipt.js'
import { normalizeReceipt } from '../server/receiptParse.js'

const sum = (obj) => Object.values(obj).reduce((a, b) => a + b, 0)

test('the sample receipt adds up', () => {
  assert.equal(sumItems(SAMPLE_RECEIPT.items), 6725)
  assert.equal(validateReceipt(SAMPLE_RECEIPT).ok, true)
})

test('validateReceipt flags a mismatch', () => {
  const r = validateReceipt({ ...SAMPLE_RECEIPT, totalCents: 9000 })
  assert.equal(r.ok, false)
  assert.equal(r.diffCents, 520)
})

test('allocateProportionally always adds up exactly', () => {
  for (const extra of [0, 1, 7, 1755, 99999]) {
    const out = allocateProportionally(extra, { a: 333, b: 667, c: 1 })
    assert.equal(sum(out), extra)
  }
})

test('allocateProportionally is deterministic and fair on ties', () => {
  const out = allocateProportionally(1, { b: 100, a: 100 })
  assert.deepEqual(out, { a: 1, b: 0 })
})

test('each person pays for their own items plus a share of tax and tip', () => {
  const items = [
    { id: 1, name: 'Burger', cents: 1000 },
    { id: 2, name: 'Salad', cents: 500 },
  ]
  const r = computeReceiptShares({ items, assignments: { 1: ['a'], 2: ['b'] }, taxCents: 150, tipCents: 0 })
  assert.equal(r.ok, true)
  assert.deepEqual(r.byUser, { a: 1100, b: 550 })
  assert.equal(r.rows.reduce((s, x) => s + x.cents, 0), 1650)
})

test('an item split between people divides evenly with remainder cents handled', () => {
  const items = [{ id: 1, name: 'Appetizer', cents: 1001 }]
  const r = computeReceiptShares({ items, assignments: { 1: ['a', 'b', 'c'] }, taxCents: 0, tipCents: 0 })
  assert.equal(sum(r.byUser), 1001)
  assert.deepEqual(Object.values(r.byUser).sort(), [333, 334, 334])
})

test('full sample receipt split four ways adds up to the total', () => {
  const items = SAMPLE_RECEIPT.items.map((it, i) => ({ id: i + 1, ...it }))
  const assignments = {
    1: ['a', 'b', 'c', 'd'], // chips and queso shared by everyone
    2: ['a'],
    3: ['b'],
    4: ['c'],
    5: ['a', 'd'],
    6: ['d'],
    7: ['b', 'c'],
  }
  const r = computeReceiptShares({ items, assignments, taxCents: SAMPLE_RECEIPT.taxCents, tipCents: SAMPLE_RECEIPT.tipCents })
  assert.equal(r.ok, true)
  assert.equal(sum(r.byUser), SAMPLE_RECEIPT.totalCents)
  assert.equal(r.rows.reduce((s, x) => s + x.cents, 0), SAMPLE_RECEIPT.totalCents)
})

test('an unassigned item blocks the calculation with a clear message', () => {
  const items = [{ id: 1, name: 'Burger', cents: 1000 }]
  const r = computeReceiptShares({ items, assignments: {}, taxCents: 0, tipCents: 0 })
  assert.equal(r.ok, false)
  assert.match(r.error, /Burger/)
})

test('normalizeReceipt converts dollars to cents and drops junk rows', () => {
  const parsed = normalizeReceipt({
    merchant: ' Cafe ',
    items: [
      { name: 'Latte', price: 4.5 },
      { name: '', price: 3 },
      { name: 'Free', price: 0 },
      { name: 'Muffin', price: 3.25 },
    ],
    tax: 0.62,
    tip: 1,
    total: 9.37,
  })
  assert.equal(parsed.merchant, 'Cafe')
  assert.deepEqual(parsed.items, [
    { name: 'Latte', cents: 450 },
    { name: 'Muffin', cents: 325 },
  ])
  assert.equal(parsed.totalCents, 937)
  assert.equal(parsed.mismatchCents, 0)
})

test('normalizeReceipt reports a mismatch and rejects empty results', () => {
  const parsed = normalizeReceipt({ items: [{ name: 'Tea', price: 3 }], tax: 0, tip: 0, total: 5 })
  assert.equal(parsed.mismatchCents, 200)
  assert.throws(() => normalizeReceipt({ items: [] }))
  assert.throws(() => normalizeReceipt(null))
})
