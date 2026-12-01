import { parseDollarsToCents } from '../src/lib/money.js'
import { sumItems, validateReceipt } from '../src/lib/receipt.js'
import { generateJson, geminiConfigured } from './gemini.js'

export const RECEIPT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    merchant: { type: 'STRING', description: 'Store or restaurant name' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          price: { type: 'NUMBER', description: 'Line total in US dollars' },
        },
        required: ['name', 'price'],
      },
    },
    tax: { type: 'NUMBER', description: 'Tax in US dollars, 0 if none' },
    tip: { type: 'NUMBER', description: 'Tip in US dollars, 0 if none' },
    total: { type: 'NUMBER', description: 'The printed grand total in US dollars' },
  },
  required: ['items', 'total'],
}

const PROMPT = [
  'Read this receipt image.',
  'List each purchased line item with its line total in US dollars. If an item has a quantity, use the line total.',
  'Do not list subtotal, tax, tip, discounts or the total as items.',
  'Return the tax, the tip (0 if there is none) and the printed grand total.',
].join(' ')

const toCents = (value) => {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0 || n > 100000) return null
  return parseDollarsToCents(n.toFixed(2))
}

// Turns raw model output into cents. Throws if no usable items were found.
export function normalizeReceipt(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) throw new Error('Receipt result was not usable')
  const items = []
  for (const it of raw.items.slice(0, 60)) {
    const name = String(it?.name ?? '').trim().slice(0, 60)
    const cents = toCents(it?.price)
    if (name && cents && cents > 0) items.push({ name, cents })
  }
  if (items.length === 0) throw new Error('No items found on the receipt')
  const taxCents = toCents(raw.tax) ?? 0
  const tipCents = toCents(raw.tip) ?? 0
  const totalCents = toCents(raw.total) ?? sumItems(items) + taxCents + tipCents
  const check = validateReceipt({ items, taxCents, tipCents, totalCents })
  return {
    merchant: String(raw.merchant ?? '').trim().slice(0, 60),
    items,
    taxCents,
    tipCents,
    totalCents,
    mismatchCents: check.diffCents,
  }
}

// Returns { source: 'ai', parsed } or { source: 'unavailable', message }. Never throws for AI problems.
export async function parseReceipt({ mimeType, data }) {
  if (!geminiConfigured()) {
    return { source: 'unavailable', message: 'AI is not set up on the server.' }
  }
  try {
    const { json } = await generateJson({
      parts: [{ text: PROMPT }, { inlineData: { mimeType, data } }],
      schema: RECEIPT_SCHEMA,
    })
    return { source: 'ai', parsed: normalizeReceipt(json) }
  } catch (err) {
    console.warn('AI receipt parse failed:', err.message)
    return { source: 'unavailable', message: 'AI could not read this receipt.' }
  }
}
