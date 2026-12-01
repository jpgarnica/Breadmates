import test from 'node:test'
import assert from 'node:assert/strict'
import { computeBalances, positionFor, settleUp } from '../src/lib/balances.js'
import { formatCents, parseDollarsToCents, splitEvenly } from '../src/lib/money.js'

test('splitEvenly gives the extra cents to the same people every time', () => {
  const a = splitEvenly(1000, ['c', 'a', 'b'])
  const b = splitEvenly(1000, ['b', 'c', 'a'])
  assert.deepEqual(a, b)
  assert.deepEqual(a.map((s) => s.cents), [334, 333, 333])
  assert.equal(a.reduce((sum, s) => sum + s.cents, 0), 1000)
})

test('splitEvenly rejects empty groups and non-integer amounts', () => {
  assert.throws(() => splitEvenly(100, []))
  assert.throws(() => splitEvenly(10.5, ['a']))
})

test('parseDollarsToCents handles good and bad input', () => {
  assert.equal(parseDollarsToCents('63'), 6300)
  assert.equal(parseDollarsToCents('$1,234.5'), 123450)
  assert.equal(parseDollarsToCents('0.07'), 7)
  assert.equal(parseDollarsToCents('abc'), null)
  assert.equal(parseDollarsToCents('-5'), null)
  assert.equal(parseDollarsToCents('1.234'), null)
  assert.equal(parseDollarsToCents(''), null)
})

test('formatCents', () => {
  assert.equal(formatCents(8743), '$87.43')
  assert.equal(formatCents(-5), '-$0.05')
})

const memberIds = ['a', 'b', 'c']

test('balances: payer is owed the other shares', () => {
  const net = computeBalances({
    memberIds,
    expenses: [{ id: 1, paid_by: 'a', amount_cents: 3000 }],
    shares: [
      { expense_id: 1, user_id: 'a', share_cents: 1000 },
      { expense_id: 1, user_id: 'b', share_cents: 1000 },
      { expense_id: 1, user_id: 'c', share_cents: 1000 },
    ],
    payments: [],
  })
  assert.deepEqual(net, { a: 2000, b: -1000, c: -1000 })
})

test('balances: a simulated payment reduces what is owed', () => {
  const net = computeBalances({
    memberIds,
    expenses: [{ id: 1, paid_by: 'a', amount_cents: 3000 }],
    shares: [
      { expense_id: 1, user_id: 'a', share_cents: 1000 },
      { expense_id: 1, user_id: 'b', share_cents: 1000 },
      { expense_id: 1, user_id: 'c', share_cents: 1000 },
    ],
    payments: [{ from_user: 'b', to_user: 'a', amount_cents: 1000 }],
  })
  assert.deepEqual(net, { a: 1000, b: 0, c: -1000 })
})

test('settleUp clears everyone with at most (people - 1) transfers', () => {
  const net = { a: 5000, b: -2000, c: -1500, d: -1500 }
  const transfers = settleUp(net)
  assert.ok(transfers.length <= 3)
  const after = { ...net }
  for (const t of transfers) {
    after[t.from] += t.cents
    after[t.to] -= t.cents
  }
  assert.deepEqual(after, { a: 0, b: 0, c: 0, d: 0 })
})

test('settleUp returns nothing when everyone is square', () => {
  assert.deepEqual(settleUp({ a: 0, b: 0 }), [])
})

test('positionFor separates what I owe from what is owed to me', () => {
  const transfers = [
    { from: 'b', to: 'a', cents: 500 },
    { from: 'a', to: 'c', cents: 200 },
  ]
  const pos = positionFor('a', transfers)
  assert.equal(pos.iOwe.length, 1)
  assert.equal(pos.owedToMe.length, 1)
})
