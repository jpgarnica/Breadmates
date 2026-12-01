import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabaseConfigured = Boolean(url && anonKey && !url.includes('your-project'))

// Placeholder values keep the app loadable when .env is not filled in yet.
export const supabase = createClient(
  supabaseConfigured ? url : 'http://localhost:54321',
  supabaseConfigured ? anonKey : 'not-configured'
)
