import test from 'node:test'
import assert from 'node:assert/strict'
import { DISPUTE_REASONS, eachText, ruleDisputeSuggestion, reasonLabel } from '../src/lib/dispute.js'

const names = { me: 'Maaz', a: 'Anthony', b: 'Rania', c: 'Juan', d: 'Abdullah' }
const nameOf = (id) => names[id]
const expense = { amount_cents: 10500, paid_by: 'a' }
const even = ['me', 'a', 'b', 'c', 'd'].map((id) => ({ user_id: id, share_cents: 2100 }))

test('four dispute reasons with labels', () => {
  assert.equal(DISPUTE_REASONS.length, 4)
  assert.equal(reasonLabel('not_mine'), 'Not my purchase')
})

test('not mine: split between the other four, exact dollars', () => {
  const text = ruleDisputeSuggestion({ reason: 'not_mine', expense, shares: even, userId: 'me', nameOf })
  assert.match(text, /remove you from this expense and split \$105\.00 between the other 4: \$26\.25 each/)
})

test('not mine with uneven cents shows both amounts', () => {
  assert.equal(eachText(10000, ['a', 'b', 'c']), '$33.34 or $33.33 each')
})

test('not mine edge cases: payer, not on expense, only person', () => {
  assert.match(ruleDisputeSuggestion({ reason: 'not_mine', expense: { ...expense, paid_by: 'me' }, shares: even, userId: 'me', nameOf }), /You paid this one/)
  assert.match(ruleDisputeSuggestion({ reason: 'not_mine', expense, shares: even.filter((s) => s.user_id !== 'me'), userId: 'me', nameOf }), /not on this expense/)
  assert.match(ruleDisputeSuggestion({ reason: 'not_mine', expense, shares: [{ user_id: 'me', share_cents: 10500 }], userId: 'me', nameOf }), /only person/)
})

test('share looks off: matches even split vs. differs', () => {
  assert.match(ruleDisputeSuggestion({ reason: 'share_off', expense, shares: even, userId: 'me', nameOf }), /matches an even split/)
  const skewed = even.map((s) => (s.user_id === 'me' ? { ...s, share_cents: 5000 } : s))
  assert.match(ruleDisputeSuggestion({ reason: 'share_off', expense, shares: skewed, userId: 'me', nameOf }), /even split between 5 people is \$21\.00 each\. Your share is \$50\.00/)
})

test('wrong amount and already paid mention who to ask / what to tap', () => {
  assert.match(ruleDisputeSuggestion({ reason: 'wrong_amount', expense, shares: even, userId: 'me', nameOf }), /ask Anthony/)
  assert.match(ruleDisputeSuggestion({ reason: 'already_paid', expense, shares: even, userId: 'me', nameOf }), /you owe Anthony \$21\.00.*Settle/)
})
