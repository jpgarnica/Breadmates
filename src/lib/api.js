import { parseExpenseBasic } from './parseExpenseBasic.js'
import { supabase } from './supabase.js'

async function authHeaders() {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
}

// Natural-language expense entry. Asks the server (which uses AI when it can).
// If the server is down or unreachable, the basic parser runs right here in the browser.
// Returns { source: 'ai' | 'basic', parsed }.
export async function parseExpenseText(text, members, meId) {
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
