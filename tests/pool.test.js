import test from 'node:test'
import assert from 'node:assert/strict'
import { canSpendFromPool, poolBalance } from '../src/lib/pool.js'

const ledger = [{ amount_cents: 4000 }, { amount_cents: 2000 }, { amount_cents: -1500 }]

test('pool balance sums contributions and purchases', () => {
  assert.equal(poolBalance(ledger), 4500)
  assert.equal(poolBalance([]), 0)
})

test('spending is blocked when the pool is too low', () => {
  assert.equal(canSpendFromPool(ledger, 4500), true)
  assert.equal(canSpendFromPool(ledger, 4501), false)
  assert.equal(canSpendFromPool([], 1), false)
  assert.equal(canSpendFromPool(ledger, 0), false)
})
