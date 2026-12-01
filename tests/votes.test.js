import test from 'node:test'
import assert from 'node:assert/strict'
import { leader, majorityWinner, ruleSuggestion, tally, validatePoll } from '../src/lib/votes.js'

test('tally counts votes per option and ignores out-of-range indexes', () => {
  assert.deepEqual(tally(3, [{ option_index: 0 }, { option_index: 2 }, { option_index: 2 }, { option_index: 9 }]), [1, 0, 2])
})

test('majority needs MORE than half of the whole household', () => {
  assert.equal(majorityWinner([3, 1, 0], 5), 0)
  assert.equal(majorityWinner([2, 2, 0], 5), null) // not a majority yet
  assert.equal(majorityWinner([2, 1, 0], 4), null) // exactly half is not a majority
  assert.equal(majorityWinner([3, 0, 0], 4), 0)
  assert.equal(majorityWinner([0, 0], 5), null)
})

test('leader returns null on no votes or a tie at the top', () => {
  assert.equal(leader([0, 0, 0]), null)
  assert.equal(leader([2, 2, 1]), null)
  assert.equal(leader([1, 3, 1]), 1)
})

test('rule-based suggestion covers each situation', () => {
  const options = ['Fix it ourselves', 'Call maintenance', 'Leave it']
  assert.match(ruleSuggestion({ options, counts: [0, 0, 0], memberCount: 5 }), /Nobody has voted/)
  assert.match(ruleSuggestion({ options, counts: [0, 3, 0], memberCount: 5 }), /majority.*Call maintenance/)
  assert.match(ruleSuggestion({ options, counts: [0, 2, 1], memberCount: 5 }), /"Call maintenance" leads.*2 people have not voted/)
  assert.match(ruleSuggestion({ options, counts: [2, 2, 0], memberCount: 5 }), /tied/)
})

test('poll validation', () => {
  assert.equal(validatePoll('Fix the washer?', ['Yes', 'No']), '')
  assert.match(validatePoll('Hi', ['Yes', 'No']), /question/i)
  assert.match(validatePoll('Fix the washer?', ['Yes', '']), /two options/)
  assert.match(validatePoll('Fix the washer?', ['Yes', 'yes']), /different/)
  assert.match(validatePoll('Fix the washer?', ['a', 'b', 'c', 'd', 'e', 'f']), /five/)
  assert.match(validatePoll('x'.repeat(141), ['a', 'b']), /140/)
})
