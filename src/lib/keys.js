// Tells Supabase key styles apart without ever printing or storing the key.
// New style: sb_publishable_... (safe for browsers) and sb_secret_... (server only).
// Old style: JWTs whose payload has role "anon" or "service_role".

function jwtRole(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(payload)).role ?? null
  } catch {
    return null
  }
}

// Returns 'missing' | 'placeholder' | 'publishable' | 'secret' | 'anon-jwt' | 'service-role-jwt' | 'unknown'
export function classifyKey(key) {
  const k = String(key ?? '').trim()
  if (!k) return 'missing'
  if (/your-|placeholder|changeme/i.test(k)) return 'placeholder'
  if (k.startsWith('sb_publishable_')) return 'publishable'
  if (k.startsWith('sb_secret_')) return 'secret'
  if (k.split('.').length === 3) {
    const role = jwtRole(k)
    if (role === 'anon') return 'anon-jwt'
    if (role === 'service_role') return 'service-role-jwt'
  }
  return 'unknown'
}

export const isPublicKind = (kind) => kind === 'publishable' || kind === 'anon-jwt'
export const isSecretKind = (kind) => kind === 'secret' || kind === 'service-role-jwt'

// Plain-language problem with the key placed in VITE_SUPABASE_ANON_KEY, or '' if it looks fine.
export function publicKeyProblem(key) {
  const kind = classifyKey(key)
  if (kind === 'missing' || kind === 'placeholder') return 'VITE_SUPABASE_ANON_KEY is not filled in.'
  if (isSecretKind(kind)) {
    return 'VITE_SUPABASE_ANON_KEY holds a SECRET key. Put the publishable key (sb_publishable_...) there, and keep the secret key only in SUPABASE_SERVICE_ROLE_KEY.'
  }
  return ''
}

// Plain-language problem with the key placed in SUPABASE_SERVICE_ROLE_KEY, or '' if it looks fine.
export function secretKeyProblem(key) {
  const kind = classifyKey(key)
  if (kind === 'missing' || kind === 'placeholder') return 'SUPABASE_SERVICE_ROLE_KEY is not filled in.'
  if (isPublicKind(kind)) {
    return 'SUPABASE_SERVICE_ROLE_KEY holds a publishable key. Put the secret key (sb_secret_...) there.'
  }
  return ''
}
