import test from 'node:test'
import assert from 'node:assert/strict'
import { parseExpenseBasic } from '../src/lib/parseExpenseBasic.js'

const members = [
  { user_id: 'juan', display_name: 'Juan' },
  { user_id: 'anthony', display_name: 'Anthony' },
  { user_id: 'rania', display_name: 'Rania' },
  { user_id: 'maaz', display_name: 'Maaz' },
  { user_id: 'abdullah', display_name: 'Abdullah' },
]
const me = 'juan'
const ids = (r) => [...r.participantIds].sort()

test('the Kroger example from the assignment', () => {
  const r = parseExpenseBasic('I paid $63 at Kroger, split between me, Anthony, and Rania.', members, me)
  assert.equal(r.amountCents, 6300)
  assert.equal(r.paidBy, 'juan')
  assert.equal(r.category, 'groceries')
  assert.deepEqual(ids(r), ['anthony', 'juan', 'rania'])
  assert.deepEqual(r.unknownNames, [])
  assert.equal(r.description, 'Kroger')
})

test('"split with" includes the payer', () => {
  const r = parseExpenseBasic('I paid $40.50 for pizza, split with Maaz', members, me)
  assert.equal(r.amountCents, 4050)
  assert.equal(r.category, 'dining')
  assert.deepEqual(ids(r), ['juan', 'maaz'])
})

test('another member as the payer', () => {
  const r = parseExpenseBasic('Abdullah paid $120 for the electric bill, everyone shares it', members, me)
  assert.equal(r.paidBy, 'abdullah')
  assert.equal(r.category, 'utilities')
  assert.equal(r.participantIds.length, 5)
})

test('no split phrase means everyone', () => {
  const r = parseExpenseBasic('I bought paper towels at Target for $18.99', members, me)
  assert.equal(r.amountCents, 1899)
  assert.equal(r.category, 'household')
  assert.equal(r.participantIds.length, 5)
})

test('a name that is not in the household is reported and left out', () => {
  const r = parseExpenseBasic('I paid $30 for dinner, split between me and Taylor', members, me)
  assert.deepEqual(r.unknownNames, ['Taylor'])
  assert.ok(!r.participantIds.includes('taylor'))
  assert.ok(r.participantIds.includes('juan'))
})

test('amount in words and with commas', () => {
  assert.equal(parseExpenseBasic('I paid 25 dollars for coffee', members, me).amountCents, 2500)
  assert.equal(parseExpenseBasic('I paid $1,250 for rent', members, me).amountCents, 125000)
})

test('bad input does not crash', () => {
  for (const text of ['', '   ', 'asdf qwer', '$', 'paid', '12345678901234567890']) {
    const r = parseExpenseBasic(text, members, me)
    assert.ok(Array.isArray(r.participantIds))
    assert.ok(r.description.length > 0)
  }
  assert.equal(parseExpenseBasic('hello there', members, me).amountCents, null)
})

test('a $0 amount comes back as 0 cents so the form can reject it', () => {
  assert.equal(parseExpenseBasic('I paid $0 for milk', members, me).amountCents, 0)
})
