// Runs "npm run doctor" (scripts/doctor.js) against fake Supabase and Gemini servers.
// Checks the PASS/FAIL lines, the fix hints, and that key values are never printed.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { execFile } from 'node:child_process'
import { ROOMMATES, roommateEmail } from '../src/lib/roommates.js'

const PUB = 'sb_publishable_fakeFAKEfake1234'
const SECRET = 'sb_secret_fakeFAKEfake5678'
const GEMINI = 'fake-gemini-key-ABCDEF'
const DEMO_PW = 'Demo-Pass-xyz-999'
const DB_PW = 'hunter2hunter2'

let supabase, gemini
let missingTables = []
let missingUnit = false
let geminiBehavior = {}

const listen = (handler) => new Promise((resolve) => { const s = http.createServer(handler); s.listen(0, '127.0.0.1', () => resolve(s)) })
const urlOf = (s) => `http://127.0.0.1:${s.address().port}`

before(async () => {
  supabase = await listen((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const key = req.headers.apikey
      const u = new URL(req.url, 'http://x')
      res.setHeader('Content-Type', 'application/json')
      const deny = () => { res.statusCode = 401; res.end('{"msg":"Invalid API key"}') }
      if (u.pathname === '/auth/v1/settings') return key === PUB ? res.end('{"external":{}}') : deny()
      if (u.pathname === '/auth/v1/admin/users') {
        if (key !== SECRET) return deny()
        return res.end(JSON.stringify({ users: ROOMMATES.map((n, i) => ({ id: 'u' + i, email: roommateEmail(n), aud: 'authenticated' })) }))
      }
      if (u.pathname === '/auth/v1/token') {
        if (key !== PUB) return deny()
        const body = JSON.parse(raw || '{}')
        if (body.password !== DEMO_PW) { res.statusCode = 400; return res.end('{"error":"invalid_grant","error_description":"Invalid login credentials"}') }
        return res.end(JSON.stringify({ access_token: 'a', token_type: 'bearer', expires_in: 3600, refresh_token: 'r', user: { id: 'u0', email: body.email, aud: 'authenticated' } }))
      }
      const m = u.pathname.match(/^\/rest\/v1\/(\w+)/)
      if (m) {
        if (key !== SECRET) return deny()
        if (missingTables.includes(m[1])) { res.statusCode = 404; return res.end('{"code":"PGRST205","message":"Could not find the table"}') }
        if (m[1] === 'households' && missingUnit && u.searchParams.get('select') === 'unit') { res.statusCode = 400; return res.end('{"code":"42703","message":"column households.unit does not exist"}') }
        if (m[1] === 'households') return res.end('[{"id":"h1"}]')
        if (m[1] === 'members') return res.end(JSON.stringify(ROOMMATES.map((n, i) => ({ user_id: 'u' + i }))))
        return res.end('[]')
      }
      res.statusCode = 404
      res.end('{}')
    })
  })
  gemini = await listen((req, res) => {
    const model = decodeURIComponent(req.url.split('/models/')[1].split(':')[0])
    req.resume()
    req.on('end', () => {
      const b = geminiBehavior[model] ?? { status: 200, body: reply({ ok: true }) }
      res.statusCode = b.status
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(b.body))
    })
  })
})
after(() => { supabase.close(); gemini.close() })

const reply = (obj) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] })

function doctor(extraEnv = {}, args = []) {
  const env = {
    PATH: process.env.PATH,
    VITE_SUPABASE_URL: urlOf(supabase),
    VITE_SUPABASE_ANON_KEY: PUB,
    SUPABASE_SERVICE_ROLE_KEY: SECRET,
    DEMO_PASSWORD: DEMO_PW,
    GEMINI_API_KEY: GEMINI,
    GEMINI_MODEL: 'model-a',
    GEMINI_MODEL_FALLBACK: 'model-b',
    GEMINI_BASE_URL: urlOf(gemini),
    ...extraEnv,
  }
  return new Promise((resolve) => {
    execFile('node', ['scripts/doctor.js', ...args], { env, cwd: new URL('..', import.meta.url).pathname }, (error, stdout, stderr) => {
      resolve({ code: error ? error.code : 0, out: stdout + stderr })
    })
  })
}

const noSecrets = (out) => {
  for (const secret of [PUB, SECRET, GEMINI, DEMO_PW, DB_PW]) assert.ok(!out.includes(secret), 'a secret value was printed')
}

test('everything good: all PASS, exit 0, no secrets printed', async () => {
  missingTables = []
  geminiBehavior = {}
  const r = await doctor()
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /PASS {2}Required variables are filled in/)
  assert.match(r.out, /PASS {2}Supabase URL and publishable key work \(publishable key\)/)
  assert.match(r.out, /PASS {2}Supabase secret key works \(secret key\)/)
  assert.match(r.out, /SKIP {2}SUPABASE_DB_URL connects/)
  assert.match(r.out, /PASS {2}Database tables exist \(14 of 14\)/)
  assert.match(r.out, /PASS {2}households\.unit column exists/)
  assert.match(r.out, /PASS {2}5 demo users exist/)
  assert.match(r.out, /PASS {2}Demo login works/)
  assert.match(r.out, /PASS {2}Gemini primary model answers \(model-a\)/)
  assert.match(r.out, /PASS {2}Gemini fallback model answers \(model-b\)/)
  assert.match(r.out, /All checks passed/)
  noSecrets(r.out)
})

test('wrong secret key fails with a plain fix hint', async () => {
  const r = await doctor({ SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_wrongwrongwrong' })
  assert.equal(r.code, 1)
  assert.match(r.out, /FAIL {2}Supabase secret key works/)
  assert.match(r.out, /Fix: Supabase rejected the secret key/)
  assert.match(r.out, /SKIP {2}Database tables exist/)
  noSecrets(r.out)
})

test('a secret key in the browser-key variable is flagged', async () => {
  const r = await doctor({ VITE_SUPABASE_ANON_KEY: SECRET })
  assert.equal(r.code, 1)
  assert.match(r.out, /FAIL {2}Supabase URL and publishable key work/)
  assert.match(r.out, /holds a SECRET key/)
  noSecrets(r.out)
})

test('missing variables are named (names only)', async () => {
  const r = await doctor({ GEMINI_API_KEY: '', DEMO_PASSWORD: '' })
  assert.equal(r.code, 1)
  assert.match(r.out, /FAIL {2}Required variables are filled in \(not set: DEMO_PASSWORD, GEMINI_API_KEY\)/)
})

test('missing tables are listed with the db:setup hint', async () => {
  missingTables = ['bills', 'votes']
  const r = await doctor()
  missingTables = []
  assert.equal(r.code, 1)
  assert.match(r.out, /FAIL {2}Database tables exist \(missing: bills, votes\)/)
  assert.match(r.out, /npm run db:setup/)
  assert.match(r.out, /SQL Editor/)
})

test('wrong demo password is reported', async () => {
  const r = await doctor({ DEMO_PASSWORD: 'not-the-seeded-password' })
  assert.equal(r.code, 1)
  assert.match(r.out, /FAIL {2}Demo login works/)
  assert.match(r.out, /npm run seed/)
})

test('Gemini 429 on the primary model gives a rate-limit hint, fallback still passes', async () => {
  geminiBehavior = { 'model-a': { status: 429, body: { error: { code: 429, message: 'quota' } } } }
  const r = await doctor()
  geminiBehavior = {}
  assert.equal(r.code, 1)
  assert.match(r.out, /FAIL {2}Gemini primary model answers \(model-a\)/)
  assert.match(r.out, /rate limit or free quota/)
  assert.match(r.out, /PASS {2}Gemini fallback model answers \(model-b\)/)
  noSecrets(r.out)
})

test('Gemini bad key and bad model name give different hints', async () => {
  geminiBehavior = {
    'model-a': { status: 400, body: { error: { code: 400, message: 'API key not valid' } } },
    'model-b': { status: 404, body: { error: { code: 404, message: 'model not found' } } },
  }
  const r = await doctor()
  geminiBehavior = {}
  assert.match(r.out, /Gemini rejected the key/)
  assert.match(r.out, /does not know the model "model-b"/)
  noSecrets(r.out)
})

test('AI_DISABLED=true skips the Gemini checks', async () => {
  const r = await doctor({ AI_DISABLED: 'true', GEMINI_API_KEY: '' })
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /SKIP {2}Gemini primary model answers \(AI_DISABLED=true\)/)
})

test('a database URL that cannot connect fails with the session pooler hint and hides the password', async () => {
  const r = await doctor({ SUPABASE_DB_URL: `postgresql://postgres:${DB_PW}@127.0.0.1:1/postgres` })
  assert.equal(r.code, 1)
  assert.match(r.out, /FAIL {2}SUPABASE_DB_URL connects/)
  assert.match(r.out, /Session pooler/)
  assert.match(r.out, /SQL editor/)
  noSecrets(r.out)
})

test('--receipt sends the sample image and prints the parsed items', async () => {
  geminiBehavior = {
    'model-a': { status: 200, body: reply({ merchant: 'Casa Verde', items: [{ name: 'Chips & Queso', price: 8.5 }, { name: 'Churros', price: 6.25 }], tax: 1.2, tip: 2, total: 17.95 }) },
  }
  // doctor's two small "ok" calls use the same fake, so give them a reply they accept too
  const r = await doctor({}, ['--receipt'])
  geminiBehavior = {}
  assert.match(r.out, /Gemini reads public\/sample-receipt\.png/)
  assert.match(r.out, /Chips & Queso\s+\$8\.50/)
  assert.match(r.out, /Total\s+\$17\.95/)
  noSecrets(r.out)
})

test('with no .env and no settings, the first line tells you how to create .env', async () => {
  const r = await new Promise((resolve) => {
    execFile('node', ['scripts/doctor.js'], { env: { PATH: process.env.PATH }, cwd: new URL('..', import.meta.url).pathname }, (error, stdout, stderr) => {
      resolve({ code: error ? error.code : 0, out: stdout + stderr })
    })
  })
  assert.equal(r.code, 1)
  assert.match(r.out, /FAIL {2}\.env file exists/)
  assert.match(r.out, /cp \.env\.example \.env/)
  assert.match(r.out, /open -e \.env/)
  assert.match(r.out, /FAIL {2}Required variables are filled in/)
  assert.match(r.out, /SKIP {2}Supabase secret key works|FAIL {2}Supabase URL and publishable key work/)
})

test('an out-of-date schema (no households.unit) is reported with the SQL Editor fix', async () => {
  missingUnit = true
  const r = await doctor()
  missingUnit = false
  assert.equal(r.code, 1)
  assert.match(r.out, /FAIL {2}households\.unit column exists/)
  assert.match(r.out, /paste all of supabase\/schema\.sql/)
  noSecrets(r.out)
})

test('doctor also checks the new tables for bill payments and disputes', async () => {
  missingTables = ['bill_payments', 'expense_disputes']
  const r = await doctor()
  missingTables = []
  assert.match(r.out, /missing: bill_payments, expense_disputes/)
})
