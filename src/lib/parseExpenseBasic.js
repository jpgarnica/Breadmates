// Basic (no AI) natural-language expense parser. Pure function, works offline.
// members: [{ user_id, display_name }]. Returns what it could find; missing parts are null or empty.
import { guessCategory } from './categories.js'
import { parseDollarsToCents } from './money.js'

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const wordRegex = (word) => new RegExp(`(^|[^A-Za-z])${escapeRegex(word)}([^A-Za-z]|$)`, 'i')

const NOT_NAMES = new Set([
  'I', 'Me', 'Myself', 'And', 'The', 'A', 'An', 'Split', 'Between', 'With', 'Among', 'Everyone', 'Everybody',
  'All', 'Evenly', 'Equally', 'Us', 'Of', 'For', 'At', 'On', 'Paid', 'Bought', 'Spent', 'Covered',
])

function findAmountCents(text) {
  const withSign = text.match(/\$\s?(\d[\d,]*(?:\.\d{1,2})?)/)
  if (withSign) return parseDollarsToCents(withSign[1])
  const words = text.match(/(\d[\d,]*(?:\.\d{1,2})?)\s*(?:dollars|bucks|usd)\b/i)
  if (words) return parseDollarsToCents(words[1])
  const decimal = text.match(/\b(\d[\d,]*\.\d{1,2})\b/)
  if (decimal) return parseDollarsToCents(decimal[1])
  return null
}

function findPayer(text, members, meId) {
  if (/\b(i|i've|ive)\s+(paid|bought|spent|covered|got|grabbed|picked up)\b/i.test(text)) return meId
  for (const m of members) {
    const re = new RegExp(`\\b${escapeRegex(m.display_name)}\\s+(paid|bought|spent|covered|got|grabbed|picked up)\\b`, 'i')
    if (re.test(text)) return m.user_id
  }
  return meId
}

function findDescription(text, category) {
  const m = text.match(/\b(?:at|for|on)\s+(?!\$)(.+?)(?=,|\.|;|\s+split\b|\s+between\b|\s+with\b|\s+among\b|\s+shared\b|$)/i)
  let desc = m ? m[1].trim() : ''
  desc = desc.replace(/^(the|a|an|some)\s+/i, '')
  if (!desc || /^\d/.test(desc)) desc = category === 'other' ? 'Shared expense' : category
  desc = desc.charAt(0).toUpperCase() + desc.slice(1)
  return desc.slice(0, 60)
}

export function parseExpenseBasic(text, members, meId) {
  const clean = String(text ?? '').trim()
  const amountCents = findAmountCents(clean)
  const paidBy = findPayer(clean, members, meId)
  const category = guessCategory(clean)
  const description = findDescription(clean, category)
  const allIds = members.map((m) => m.user_id)

  let participantIds = allIds
  const unknownNames = []
  const everyone = /\b(everyone|everybody|all of us|evenly|equally|the house|whole house)\b/i.test(clean)

  if (!everyone) {
    const phrase = clean.match(/\b(split(?:\s+it)?\s+(?:between|among|with)|shared?\s+with|between|among|with)\b\s*(.*)$/i)
    if (phrase) {
      const segment = phrase[2]
      const includesPayer = /\bwith\b/i.test(phrase[1]) // "split with X" means the payer shares too
      const found = new Set()
      if (/\b(me|myself|i)\b/i.test(segment)) found.add(meId)
      for (const m of members) if (wordRegex(m.display_name).test(segment)) found.add(m.user_id)
      for (const word of segment.match(/\b[A-Z][a-z]+\b/g) ?? []) {
        const known = members.some((m) => m.display_name.toLowerCase() === word.toLowerCase())
        if (!known && !NOT_NAMES.has(word) && !unknownNames.includes(word)) unknownNames.push(word)
      }
      if (found.size > 0) {
        if (includesPayer) found.add(paidBy)
        participantIds = allIds.filter((id) => found.has(id))
      }
    }
  }

  return { amountCents, paidBy, category, description, participantIds, unknownNames }
}
