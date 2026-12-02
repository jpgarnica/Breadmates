import { DISPUTE_REASONS, ruleDisputeSuggestion } from '../src/lib/dispute.js'
import { formatCents } from '../src/lib/money.js'
import { generateJson, geminiConfigured } from './gemini.js'
import { HttpError } from './http.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const DISPUTE_SCHEMA = {
  type: 'OBJECT',
  properties: { suggestion: { type: 'STRING', description: 'One or two plain sentences' } },
  required: ['suggestion'],
}

// Loads the expense and its shares with the caller's own token, so row level security decides what is visible.
export async function loadExpense(expenseId, token) {
  if (!UUID.test(String(expenseId))) throw new HttpError(400, 'That expense id is not valid.')
  const url = process.env.VITE_SUPABASE_URL
  const headers = { apikey: process.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
  const get = async (path) => {
    const res = await fetch(`${url}/rest/v1/${path}`, { headers, signal: AbortSignal.timeout(8000) })
    if (!res.ok) throw new HttpError(503, 'Could not load the expense.')
    return res.json()
  }
  const rows = await get(`expenses?id=eq.${expenseId}&select=description,amount_cents,paid_by`)
  if (rows.length === 0) throw new HttpError(404, 'Expense not found.')
  const shares = await get(`expense_shares?expense_id=eq.${expenseId}&select=user_id,share_cents`)
  return { expense: rows[0], shares }
}

export function buildDisputePrompt({ reasonText, note, expense, baseline, payer }) {
  return [
    'You help roommates fix a disputed shared expense fairly.',
    `Expense: ${expense.description}, ${formatCents(expense.amount_cents)}, paid by ${payer}.`,
    `The roommate's reason: ${reasonText}.`,
    note ? `Their note: """${note}"""` : 'They added no note.',
    `A rule-based suggestion is: ${baseline}`,
    'Rewrite it as one or two short, friendly sentences. Keep every dollar amount and name exactly as given. Do not invent numbers or facts.',
    'This is only a suggestion the roommate will review before sending it.',
  ].join('\n')
}

// Returns { source: 'ai' | 'basic', suggestion }.
export async function suggestDispute({ expenseId, reason, note, token, user, members }) {
  if (!DISPUTE_REASONS.some((r) => r.key === reason)) throw new HttpError(400, 'Pick a reason first.')
  const { expense, shares } = await loadExpense(expenseId, token)
  const nameOf = (id) => members.find((m) => m.user_id === id)?.display_name ?? 'someone'
  const baseline = ruleDisputeSuggestion({ reason, expense, shares, userId: user.id, nameOf })
  const basic = { source: 'basic', suggestion: baseline }
  if (!geminiConfigured()) return basic
  try {
    const reasonText = DISPUTE_REASONS.find((r) => r.key === reason).label
    const cleanNote = String(note ?? '').trim().slice(0, 200)
    const { json } = await generateJson({
      parts: [{ text: buildDisputePrompt({ reasonText, note: cleanNote, expense, baseline, payer: nameOf(expense.paid_by) }) }],
      schema: DISPUTE_SCHEMA,
    })
    const text = String(json?.suggestion ?? '').trim().slice(0, 400)
    if (!text) throw new Error('empty suggestion')
    return { source: 'ai', suggestion: text }
  } catch (err) {
    console.warn('AI dispute suggestion failed, using rule-based message:', err.message)
    return basic
  }
}
