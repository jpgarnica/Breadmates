import { CATEGORIES } from '../src/lib/categories.js'
import { parseDollarsToCents } from '../src/lib/money.js'
import { parseExpenseBasic } from '../src/lib/parseExpenseBasic.js'
import { generateJson, geminiConfigured } from './gemini.js'

const MAX_CENTS = 10000000

export const EXPENSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    amount: { type: 'NUMBER', description: 'Total in US dollars, or 0 if no amount is stated' },
    payer: { type: 'STRING', description: 'Name of the person who paid' },
    category: { type: 'STRING', enum: CATEGORIES },
    description: { type: 'STRING', description: 'Short label, like "Kroger groceries"' },
    participants: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Names of everyone who shares the cost' },
    note: { type: 'STRING', description: 'One short sentence about any assumption made' },
  },
  required: ['amount', 'payer', 'category', 'description', 'participants'],
}

export function buildPrompt({ text, members, meId }) {
  const me = members.find((m) => m.user_id === meId)?.display_name ?? 'the speaker'
  return [
    'You turn one roommate\'s message into a structured shared expense.',
    `Household members: ${members.map((m) => m.display_name).join(', ')}.`,
    `The message was typed by ${me}. "I", "me" and "my" mean ${me}.`,
    `Categories: ${CATEGORIES.join(', ')}.`,
    'Use only the household member names above for payer and participants. If the message names someone who is not a member, leave them out.',
    'If no one is named as sharing, include every household member. If the person who paid is sharing, include them in participants.',
    'If there is no dollar amount, set amount to 0.',
    `Message: """${text}"""`,
  ].join('\n')
}

// Turns raw model output into the same shape the basic parser returns. Throws if it is unusable.
export function normalizeAiResult(raw, members, meId) {
  if (!raw || typeof raw !== 'object') throw new Error('AI result was not an object')
  const byName = (name) => {
    const n = String(name ?? '').trim().toLowerCase()
    if (!n) return null
    if (n === 'me' || n === 'i' || n === 'myself') return meId
    return members.find((m) => m.display_name.toLowerCase() === n)?.user_id ?? null
  }

  const amount = Number(raw.amount)
  let amountCents = null
  if (Number.isFinite(amount) && amount > 0) {
    amountCents = parseDollarsToCents(amount.toFixed(2))
    if (amountCents === null || amountCents > MAX_CENTS) amountCents = null
  }

  const paidBy = byName(raw.payer) ?? meId
  const category = CATEGORIES.includes(raw.category) ? raw.category : 'other'
  const description = String(raw.description ?? '').trim().slice(0, 60) || 'Shared expense'

  const ids = new Set()
  const unknownNames = []
  for (const name of Array.isArray(raw.participants) ? raw.participants : []) {
    const id = byName(name)
    if (id) ids.add(id)
    else if (String(name).trim()) unknownNames.push(String(name).trim())
  }
  const participantIds = ids.size ? members.map((m) => m.user_id).filter((id) => ids.has(id)) : members.map((m) => m.user_id)

  return { amountCents, paidBy, category, description, participantIds, unknownNames, note: String(raw.note ?? '').slice(0, 200) }
}

// Returns { source: 'ai' | 'basic', parsed }.
export async function parseExpense({ text, members, meId }) {
  if (geminiConfigured()) {
    try {
      const { json } = await generateJson({ parts: [{ text: buildPrompt({ text, members, meId }) }], schema: EXPENSE_SCHEMA })
      return { source: 'ai', parsed: normalizeAiResult(json, members, meId) }
    } catch (err) {
      console.warn('AI expense parse failed, using basic parser:', err.message)
    }
  }
  return { source: 'basic', parsed: parseExpenseBasic(text, members, meId) }
}
