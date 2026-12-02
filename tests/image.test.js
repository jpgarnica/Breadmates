import test from 'node:test'
import assert from 'node:assert/strict'
import { fitWithin } from '../src/lib/image.js'

test('fitWithin shrinks the longest side to 1600 and keeps the shape', () => {
  assert.deepEqual(fitWithin(4000, 3000), { width: 1600, height: 1200 })
  assert.deepEqual(fitWithin(1200, 3200), { width: 600, height: 1600 })
})
test('fitWithin never enlarges and handles odd input', () => {
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 })
  assert.deepEqual(fitWithin(1600, 1600), { width: 1600, height: 1600 })
  assert.deepEqual(fitWithin(0, 0), { width: 0, height: 0 })
  assert.deepEqual(fitWithin(10000, 1), { width: 1600, height: 1 })
})
