// Pure voting helpers.

// counts[i] = number of votes for option i.
export function tally(optionCount, votes) {
  const counts = Array(optionCount).fill(0)
  for (const v of votes) if (v.option_index >= 0 && v.option_index < optionCount) counts[v.option_index] += 1
  return counts
}

// A strict majority of the WHOLE household (not just those who voted) closes a poll.
// Returns the winning option index, or null.
export function majorityWinner(counts, memberCount) {
  for (let i = 0; i < counts.length; i++) if (counts[i] * 2 > memberCount) return i
  return null
}

// Index of the single leading option, or null if nothing leads (no votes, or a tie at the top).
export function leader(counts) {
  const max = Math.max(...counts)
  if (max === 0) return null
  const tops = counts.flatMap((c, i) => (c === max ? [i] : []))
  return tops.length === 1 ? tops[0] : null
}

// Rule-based suggestion used when AI is unavailable. Plain sentences, no AI.
export function ruleSuggestion({ options, counts, memberCount }) {
  const voted = counts.reduce((a, b) => a + b, 0)
  if (voted === 0) return 'Nobody has voted yet. Ask everyone to vote, then decide.'
  const winner = majorityWinner(counts, memberCount)
  if (winner !== null) return `A majority (${counts[winner]} of ${memberCount}) chose "${options[winner]}". Go with that.`
  const lead = leader(counts)
  const waiting = memberCount - voted
  if (lead !== null) {
    return `"${options[lead]}" leads with ${counts[lead]} of ${voted} votes cast. ${waiting} ${waiting === 1 ? 'person has' : 'people have'} not voted yet, so wait for them or call it if the group agrees.`
  }
  return `The vote is tied at the top. Discuss it as a house, or ask the ${waiting > 0 ? `${waiting} remaining` : 'tied'} ${waiting === 1 ? 'person' : 'people'} to break the tie.`
}

export function validatePoll(question, options) {
  const q = question.trim()
  if (q.length < 5) return 'Write the question in at least a few words.'
  if (q.length > 140) return 'Keep the question under 140 characters.'
  const clean = options.map((o) => o.trim()).filter(Boolean)
  if (clean.length < 2) return 'Give at least two options.'
  if (clean.length > 5) return 'Use at most five options.'
  if (clean.some((o) => o.length > 60)) return 'Keep each option under 60 characters.'
  if (new Set(clean.map((o) => o.toLowerCase())).size !== clean.length) return 'Each option must be different.'
  return ''
}
