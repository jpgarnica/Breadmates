// npm run doctor            checks .env, Supabase, the database and Gemini
// npm run doctor -- --receipt   also sends public/sample-receipt.png to Gemini
// Prints one PASS / FAIL / SKIP line per check. Never prints key values.
import 'dotenv/config'
import fs from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { APP_NAME } from '../src/config/app.js'
import { classifyKey, publicKeyProblem, secretKeyProblem } from '../src/lib/keys.js'
import { formatCents } from '../src/lib/money.js'
import { HOUSEHOLD_NAME, ROOMMATES, roommateEmail } from '../src/lib/roommates.js'
import { aiDisabled, callModel, geminiModels } from '../server/gemini.js'
import { parseReceipt } from '../server/receiptParse.js'
import { makePgClient } from './lib/db.js'

const env = process.env
const withReceipt = process.argv.includes('--receipt')
const TABLES = [
  'households', 'members', 'expenses', 'expense_shares', 'payments', 'shopping_items',
  'pool_ledger', 'bills', 'polls', 'votes', 'fund_plans', 'fund_contributions',
  'bill_payments', 'expense_disputes', 'messages',
]

// ---- never print secrets ----
const secretValues = () => {
  const values = [env.SUPABASE_SERVICE_ROLE_KEY, env.VITE_SUPABASE_ANON_KEY, env.GEMINI_API_KEY, env.DEMO_PASSWORD]
  try {
    const password = new URL(env.SUPABASE_DB_URL).password
    if (password) values.push(decodeURIComponent(password), password)
  } catch {
    // not a URL, nothing extra to hide
  }
  if (env.SUPABASE_DB_URL) values.push(env.SUPABASE_DB_URL)
  return values.filter((v) => v && v.length >= 6)
}
const scrub = (text) => secretValues().reduce((out, v) => out.split(v).join('***'), String(text))

// ---- output ----
let failures = 0
const line = (status, label, hint) => {
  if (status === 'FAIL') failures += 1
  console.log(`${status.padEnd(4)}  ${label}`)
  if (hint) console.log(`      Fix: ${scrub(hint)}`)
}
const pass = (label) => line('PASS', label)
const fail = (label, hint) => line('FAIL', label, hint)
const skip = (label, why) => line('SKIP', `${label} (${why})`)

const missing = (v) => !v || !v.trim()
const placeholder = (v) => /^your-|your-project/i.test(v ?? '')

// ---- checks ----
function checkNode() {
  const major = Number(process.versions.node.split('.')[0])
  if (major >= 22) return pass(`Node.js is version 22 or newer (you have ${process.versions.node})`)
  fail(`Node.js is version 22 or newer (you have ${process.versions.node})`, 'Install the current LTS version from nodejs.org, then open a new Terminal window and run: node -v')
}

async function checkEnvFile() {
  if (fs.existsSync(new URL('../.env', import.meta.url))) pass('.env file exists')
  else if (!missing(env.VITE_SUPABASE_URL)) pass('Settings found in the environment (there is no .env file)')
  else fail('.env file exists', 'In Terminal, run: cp .env.example .env   then open it with: open -e .env')
}

function checkVariables() {
  const needAi = !aiDisabled()
  const required = [
    'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'DEMO_PASSWORD',
    ...(needAi ? ['GEMINI_API_KEY'] : []),
  ]
  const bad = required.filter((name) => missing(env[name]) || (name !== 'DEMO_PASSWORD' && placeholder(env[name])))
  if (bad.length === 0) return pass('Required variables are filled in')
  fail(`Required variables are filled in (not set: ${bad.join(', ')})`, 'Open .env with: open -e .env   and replace each placeholder with the real value. See SETUP_MAC.md.')
}

const supabaseUsable = () => !missing(env.VITE_SUPABASE_URL) && !placeholder(env.VITE_SUPABASE_URL)
const baseUrl = () => env.VITE_SUPABASE_URL.replace(/\/+$/, '')

async function checkPublicKey() {
  const label = 'Supabase URL and publishable key work'
  const keyProblem = publicKeyProblem(env.VITE_SUPABASE_ANON_KEY)
  if (!supabaseUsable()) return fail(label, 'Set VITE_SUPABASE_URL to your project URL (Project Settings > API), like https://abcd1234.supabase.co')
  if (keyProblem) return fail(label, keyProblem)
  try {
    const res = await fetch(`${baseUrl()}/auth/v1/settings`, {
      headers: { apikey: env.VITE_SUPABASE_ANON_KEY },
      signal: AbortSignal.timeout(10000),
    })
    if (res.ok) return pass(`${label} (${classifyKey(env.VITE_SUPABASE_ANON_KEY)} key)`)
    if (res.status === 401 || res.status === 403) {
      return fail(label, 'Supabase rejected the key. Copy the publishable key again from Project Settings > API Keys into VITE_SUPABASE_ANON_KEY.')
    }
    return fail(label, `Supabase answered HTTP ${res.status}. If the project is paused, restore it from the Supabase dashboard, then run doctor again.`)
  } catch {
    fail(label, 'Could not reach the URL. Check VITE_SUPABASE_URL for typos and check your internet. A paused project also fails: restore it from the Supabase dashboard.')
  }
}

let admin = null
async function checkSecretKey() {
  const label = 'Supabase secret key works'
  const problem = secretKeyProblem(env.SUPABASE_SERVICE_ROLE_KEY)
  if (!supabaseUsable()) return skip(label, 'fix the Supabase URL first')
  if (problem) return fail(label, problem)
  const client = createClient(baseUrl(), env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await client.auth.admin.listUsers({ page: 1, perPage: 1 })
  if (error) {
    return fail(label, 'Supabase rejected the secret key. Copy the secret key (sb_secret_...) again from Project Settings > API Keys into SUPABASE_SERVICE_ROLE_KEY.')
  }
  admin = client
  pass(`${label} (${classifyKey(env.SUPABASE_SERVICE_ROLE_KEY)} key)`)
}

async function checkDbUrl() {
  const label = 'SUPABASE_DB_URL connects'
  if (missing(env.SUPABASE_DB_URL)) return skip(label, 'not set; that is fine, paste supabase/schema.sql into the Supabase SQL editor instead')
  const client = makePgClient(env.SUPABASE_DB_URL)
  try {
    await client.connect()
    await client.query('select 1')
    pass(label)
  } catch {
    fail(label, 'The database connection failed. Use the "Session pooler" connection string (Connect button in Supabase), with your database password filled in. Or leave SUPABASE_DB_URL empty and paste supabase/schema.sql into the SQL editor.')
  } finally {
    await client.end().catch(() => {})
  }
}

async function checkTables() {
  const label = 'Database tables exist'
  if (!admin) return skip(label, 'needs the secret key to work')
  const absent = []
  const other = []
  for (const table of TABLES) {
    const { error } = await admin.from(table).select('*').limit(1)
    if (!error) continue
    if (error.code === 'PGRST205' || error.code === '42P01') absent.push(table)
    else other.push(table)
  }
  if (absent.length === 0 && other.length === 0) return pass(`${label} (${TABLES.length} of ${TABLES.length})`)
  if (absent.length) {
    return fail(`${label} (missing: ${absent.join(', ')})`, 'Run: npm run db:setup   If that cannot connect, open the Supabase SQL Editor, paste all of supabase/schema.sql, and press Run.')
  }
  fail(`${label} (could not read: ${other.join(', ')})`, 'Run: npm run db:setup   then run doctor again.')
}

async function checkUnit() {
  const label = 'households.unit column exists'
  if (!admin) return skip(label, 'needs the secret key to work')
  const { error } = await admin.from('households').select('unit').limit(1)
  if (error) {
    return fail(label, 'The database schema is out of date. Open the Supabase SQL Editor, paste all of supabase/schema.sql, and press Run. It is safe to run again.')
  }
  pass(label)
}

async function checkShoppingFor() {
  const label = 'shopping_items.for_user_ids column exists'
  if (!admin) return skip(label, 'needs the secret key to work')
  const { error } = await admin.from('shopping_items').select('for_user_ids').limit(1)
  if (error) {
    return fail(label, 'The database schema is out of date (round 3). Open the Supabase SQL Editor, paste all of supabase/schema.sql, and press Run. It is safe to run again.')
  }
  pass(label)
}

let usersFound = false
async function checkUsers() {
  const label = `${ROOMMATES.length} demo users exist`
  if (!admin) return skip(label, 'needs the secret key to work')
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (error) return fail(label, 'Could not list users. Check the secret key, then run doctor again.')
  const emails = new Set(data.users.map((u) => u.email))
  const absent = ROOMMATES.filter((name) => !emails.has(roommateEmail(name)))
  if (absent.length === 0) {
    usersFound = true
    return pass(`${label} (${ROOMMATES.join(', ')})`)
  }
  fail(`${label} (missing: ${absent.join(', ')})`, 'Run: npm run seed')
}

async function checkHousehold() {
  const label = `Household "${HOUSEHOLD_NAME}" has ${ROOMMATES.length} members`
  if (!admin) return skip(label, 'needs the secret key to work')
  const { data: hh, error } = await admin.from('households').select('id').eq('name', HOUSEHOLD_NAME)
  if (error || !hh?.length) return fail(label, 'Run: npm run seed   (or npm run seed:reset to start fresh)')
  const { data: members } = await admin.from('members').select('user_id').eq('household_id', hh[0].id)
  if ((members ?? []).length === ROOMMATES.length) return pass(label)
  fail(`${label} (found ${(members ?? []).length})`, 'Run: npm run seed:reset')
}

async function checkDemoLogin() {
  const label = `Demo login works (${ROOMMATES[0]})`
  if (!usersFound || publicKeyProblem(env.VITE_SUPABASE_ANON_KEY)) return skip(label, 'needs the demo users and the publishable key')
  const client = createClient(baseUrl(), env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await client.auth.signInWithPassword({ email: roommateEmail(ROOMMATES[0]), password: env.DEMO_PASSWORD })
  if (error) return fail(label, 'The password in DEMO_PASSWORD does not match the seeded users. Run: npm run seed   (it resets the demo passwords to DEMO_PASSWORD).')
  pass(label)
}

function explainGeminiError(err, model) {
  const status = err?.status ?? Number((String(err?.message).match(/\b([45]\d\d)\b/) ?? [])[1])
  const text = String(err?.message ?? err)
  if (status === 429) return `Gemini says the rate limit or free quota for ${model} is used up. Wait a minute and run doctor again, or switch GEMINI_MODEL / GEMINI_MODEL_FALLBACK in .env.`
  if (status === 404) return `Gemini does not know the model "${model}". Look up Google's current free Gemini models and fix GEMINI_MODEL or GEMINI_MODEL_FALLBACK in .env.`
  if (status === 400 || status === 401 || status === 403) return 'Gemini rejected the key. Create a new free key in Google AI Studio and paste it into GEMINI_API_KEY in .env.'
  return `Could not get an answer from Gemini (${scrub(text).slice(0, 120)}). Check your internet connection and try again.`
}

async function checkGemini() {
  if (aiDisabled()) {
    skip('Gemini primary model answers', 'AI_DISABLED=true')
    skip('Gemini fallback model answers', 'AI_DISABLED=true')
    return
  }
  const [primary, fallback] = geminiModels()
  const targets = [
    ['primary', primary],
    ['fallback', fallback ?? primary],
  ]
  for (const [role, model] of targets) {
    const label = `Gemini ${role} model answers (${model})`
    if (missing(env.GEMINI_API_KEY) || placeholder(env.GEMINI_API_KEY)) {
      skip(label, 'fill in GEMINI_API_KEY first')
      continue
    }
    try {
      const json = await callModel(model, {
        parts: [{ text: 'Reply with the JSON {"ok": true}.' }],
        schema: { type: 'OBJECT', properties: { ok: { type: 'BOOLEAN' } }, required: ['ok'] },
      })
      if (json?.ok === true) pass(label)
      else fail(label, 'The model answered, but not in the expected format. Try a different model name in .env.')
    } catch (err) {
      fail(label, explainGeminiError(err, model))
    }
  }
}

async function checkReceipt() {
  const label = 'Gemini reads public/sample-receipt.png'
  if (aiDisabled()) return skip(label, 'AI_DISABLED=true')
  if (missing(env.GEMINI_API_KEY) || placeholder(env.GEMINI_API_KEY)) return skip(label, 'fill in GEMINI_API_KEY first')
  const data = fs.readFileSync(new URL('../public/sample-receipt.png', import.meta.url)).toString('base64')
  const result = await parseReceipt({ mimeType: 'image/png', data })
  if (result.source !== 'ai') {
    return fail(label, 'Gemini could not read the receipt image. Check the two Gemini lines above, then try again.')
  }
  const r = result.parsed
  pass(`${label} (${r.items.length} items)`)
  for (const item of r.items) console.log(`        ${item.name.padEnd(24)} ${formatCents(item.cents).padStart(9)}`)
  console.log(`        ${'Tax'.padEnd(24)} ${formatCents(r.taxCents).padStart(9)}`)
  console.log(`        ${'Tip'.padEnd(24)} ${formatCents(r.tipCents).padStart(9)}`)
  console.log(`        ${'Total'.padEnd(24)} ${formatCents(r.totalCents).padStart(9)}`)
  console.log(r.mismatchCents === 0 ? '        Items, tax and tip add up to the total.' : `        Warning: items, tax and tip are off by ${formatCents(Math.abs(r.mismatchCents))}.`)
}

console.log(`${APP_NAME} doctor\n`)
checkNode()
await checkEnvFile()
checkVariables()
await checkPublicKey()
await checkSecretKey()
await checkDbUrl()
await checkTables()
await checkUnit()
await checkShoppingFor()
await checkUsers()
await checkHousehold()
await checkDemoLogin()
await checkGemini()
if (withReceipt) await checkReceipt()

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check${failures === 1 ? '' : 's'} failed. Fix the lines marked FAIL, then run: npm run doctor`)
process.exit(failures === 0 ? 0 : 1)
