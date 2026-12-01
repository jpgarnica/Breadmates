import 'dotenv/config'
import fs from 'node:fs'
import pg from 'pg'

const url = process.env.SUPABASE_DB_URL
if (!url) {
  console.log('SUPABASE_DB_URL is empty.')
  console.log('Open your Supabase project, go to SQL Editor, paste the contents of')
  console.log('supabase/schema.sql, and press Run. See supabase/README.md.')
  process.exit(0)
}

const sql = fs.readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8')
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })

try {
  await client.connect()
  await client.query(sql)
  console.log('Schema applied.')
} catch (err) {
  console.error('Schema failed:', err.message)
  process.exitCode = 1
} finally {
  await client.end().catch(() => {})
}
