import { publicKeyProblem } from '../src/lib/keys.js'
import { HttpError } from './http.js'

// Checks the Supabase access token sent by the browser, then loads the caller's household
// members using that same token, so row level security decides what the caller may see.
export async function authenticate(req) {
  const url = process.env.VITE_SUPABASE_URL
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || url.includes('your-project') || publicKeyProblem(anonKey)) {
    throw new HttpError(503, 'The server has no valid Supabase settings. Fill in .env and restart. Run "npm run doctor" to check.')
  }
  const header = req.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token) throw new HttpError(401, 'Log in first.')

  const headers = { apikey: anonKey, Authorization: `Bearer ${token}` }
  let userRes
  try {
    userRes = await fetch(`${url}/auth/v1/user`, { headers, signal: AbortSignal.timeout(8000) })
  } catch {
    throw new HttpError(503, 'Could not reach Supabase to check your login.')
  }
  if (!userRes.ok) throw new HttpError(401, 'Your login expired. Log in again.')
  const user = await userRes.json()

  let membersRes
  try {
    membersRes = await fetch(`${url}/rest/v1/members?select=user_id,display_name&order=display_name`, {
      headers,
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    throw new HttpError(503, 'Could not load your household.')
  }
  if (!membersRes.ok) throw new HttpError(503, 'Could not load your household.')
  const members = await membersRes.json()
  if (!members.some((m) => m.user_id === user.id)) throw new HttpError(403, 'You are not in a household.')
  return { user, token, members }
}
