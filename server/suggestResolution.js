import { leader, majorityWinner, ruleSuggestion, tally } from '../src/lib/votes.js'
import { generateJson, geminiConfigured } from './gemini.js'
import { HttpError } from './http.js'

export const SUGGESTION_SCHEMA = {
  type: 'OBJECT',
  properties: { recommendation: { type: 'STRING', description: 'One or two plain sentences' } },
  required: ['recommendation'],
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Loads the poll and its votes with the caller's own token, so row level security decides what is visible.
export async function loadPoll(pollId, token) {
  if (!UUID.test(String(pollId))) throw new HttpError(400, 'That poll id is not valid.')
  const url = process.env.VITE_SUPABASE_URL
  const headers = { apikey: process.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
  const get = async (path) => {
    const res = await fetch(`${url}/rest/v1/${path}`, { headers, signal: AbortSignal.timeout(8000) })
    if (!res.ok) throw new HttpError(503, 'Could not load the poll.')
    return res.json()
  }
  const polls = await get(`polls?id=eq.${pollId}&select=question,options,status`)
  if (polls.length === 0) throw new HttpError(404, 'Poll not found.')
  const votes = await get(`votes?poll_id=eq.${pollId}&select=option_index`)
  return { poll: polls[0], votes }
}

export function buildSuggestionPrompt({ poll, counts, memberCount }) {
  const lines = poll.options.map((o, i) => `- ${o}: ${counts[i]} vote${counts[i] === 1 ? '' : 's'}`)
  return [
    'You help a household of roommates settle a shared problem fairly.',
    `Question: ${poll.question}`,
    'Options and current votes:',
    ...lines,
    `${counts.reduce((a, b) => a + b, 0)} of ${memberCount} roommates have voted.`,
    'Give a short, fair recommendation in one or two sentences. This is only a suggestion for the roommates to consider.',
    'Use only the facts above. Mention it if the vote is tied or not everyone has voted. Do not invent costs or details.',
  ].join('\n')
}

// Returns { source: 'ai' | 'basic', suggestion }.
export async function suggestResolution({ pollId, token, memberCount }) {
  const { poll, votes } = await loadPoll(pollId, token)
  const options = Array.isArray(poll.options) ? poll.options.map(String) : []
  const counts = tally(options.length, votes)
  const basic = { source: 'basic', suggestion: ruleSuggestion({ options, counts, memberCount }) }
  if (!geminiConfigured()) return basic
  try {
    const { json } = await generateJson({
      parts: [{ text: buildSuggestionPrompt({ poll: { ...poll, options }, counts, memberCount }) }],
      schema: SUGGESTION_SCHEMA,
    })
    const text = String(json?.recommendation ?? '').trim().slice(0, 400)
    if (!text) throw new Error('empty suggestion')
    return { source: 'ai', suggestion: text }
  } catch (err) {
    console.warn('AI suggestion failed, using rule-based message:', err.message)
    return basic
  }
}

export { leader, majorityWinner }
