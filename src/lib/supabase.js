import { createClient } from '@supabase/supabase-js'
import { publicKeyProblem } from './keys.js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// Works with the new publishable key (sb_publishable_...) or the old anon key.
const urlOk = Boolean(url) && !url.includes('your-project')
export const supabaseConfigError = !urlOk ? 'VITE_SUPABASE_URL is not filled in.' : publicKeyProblem(key)
export const supabaseConfigured = supabaseConfigError === ''

// Placeholder values keep the app loadable when .env is not filled in yet.
export const supabase = createClient(
  supabaseConfigured ? url : 'http://localhost:54321',
  supabaseConfigured ? key : 'not-configured'
)
