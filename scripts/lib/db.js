import pg from 'pg'

// Supabase needs SSL. A database on this computer usually does not.
export function makePgClient(connectionString) {
  let host = ''
  try {
    host = new URL(connectionString).hostname
  } catch {
    // keep going: pg will report the bad connection string itself
  }
  const local = !host || host === 'localhost' || host === '127.0.0.1' || host.startsWith('/')
  return new pg.Client({ connectionString, ssl: local ? false : { rejectUnauthorized: false } })
}
