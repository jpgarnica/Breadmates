import { resizeReceiptImage } from './image.js'
import { parseExpenseBasic } from './parseExpenseBasic.js'
import { smartAddEnabled } from './prefs.js'
import { supabase } from './supabase.js'

async function authHeaders() {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(new Error('Could not read that file.'))
    reader.readAsDataURL(file)
  })
}

// Receipt reading. Returns { source: 'ai', parsed } or { source: 'unavailable', message }.
// Never throws for AI problems, so the manual entry path always stays open.
export async function parseReceiptImage(original) {
  const file = await resizeReceiptImage(original) // max 1600px, JPEG 0.8
  const data = await fileToBase64(file)
  let res
  try {
    res = await fetch('/api/parse-receipt', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ mimeType: file.type, data }),
      signal: AbortSignal.timeout(45000),
    })
  } catch {
    return { source: 'unavailable', message: 'The AI server is not reachable.' }
  }
  if (res.status === 400) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || 'That image could not be used.')
  }
  if (!res.ok) return { source: 'unavailable', message: 'AI is unavailable right now.' }
  return res.json()
}

// Natural-language expense entry. Asks the server (which uses AI when it can).
// If the server is down or unreachable, the basic parser runs right here in the browser.
// Returns { source: 'ai' | 'basic', parsed }.
export async function parseExpenseText(text, members, meId) {
  // Smart add switched off in More: use the built-in basic parser only (no AI call).
  if (!smartAddEnabled()) return { source: 'basic', parsed: parseExpenseBasic(text, members, meId) }
  let res
  try {
    res = await fetch('/api/parse-expense', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(35000),
    })
  } catch {
    return { source: 'basic', parsed: parseExpenseBasic(text, members, meId) }
  }
  if (res.status === 400) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || 'That message could not be read.')
  }
  if (!res.ok) return { source: 'basic', parsed: parseExpenseBasic(text, members, meId) }
  return res.json()
}

// "Ask AI for a suggestion" on a poll. Falls back to a rule-based message if the server cannot help.
// Returns { source: 'ai' | 'basic', suggestion }.
export async function suggestResolution(pollId, fallbackText) {
  try {
    const res = await fetch('/api/suggest-resolution', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ pollId }),
      signal: AbortSignal.timeout(35000),
    })
    if (res.ok) return await res.json()
  } catch {
    // fall through to the rule-based message
  }
  return { source: 'basic', suggestion: fallbackText }
}

// "Get a fair suggestion" on a disputed expense. Falls back to the rule-based text if the server cannot help.
// Returns { source: 'ai' | 'basic', suggestion }.
export async function suggestDispute({ expenseId, reason, note }, fallbackText) {
  try {
    const res = await fetch('/api/suggest-dispute', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ expenseId, reason, note }),
      signal: AbortSignal.timeout(35000),
    })
    if (res.ok) return await res.json()
  } catch {
    // fall through to the rule-based message
  }
  return { source: 'basic', suggestion: fallbackText }
}
