// Server tests against fake Supabase and fake Gemini servers. No real keys or network needed.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createApp } from '../server/app.js'

const MEMBERS = [
  { user_id: 'juan', display_name: 'Juan' },
  { user_id: 'anthony', display_name: 'Anthony' },
  { user_id: 'rania', display_name: 'Rania' },
]

const EXPENSE = '44444444-4444-4444-4444-444444444444'
let supabase, gemini, api
const geminiCalls = []
let geminiBehavior = {} // model -> { status, body }

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler)
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}
const urlOf = (server) => `http://127.0.0.1:${server.address().port}`

before(async () => {
  supabase = await listen((req, res) => {
    const ok = req.headers.authorization === 'Bearer good'
    res.setHeader('Content-Type', 'application/json')
    if (req.url.startsWith('/auth/v1/user')) {
      res.statusCode = ok ? 200 : 401
      return res.end(JSON.stringify(ok ? { id: 'juan' } : { msg: 'bad token' }))
    }
    if (req.url.startsWith('/rest/v1/members')) {
      res.statusCode = ok ? 200 : 401
      return res.end(JSON.stringify(ok ? MEMBERS : []))
    }
    if (req.url.startsWith('/rest/v1/expenses')) {
      res.statusCode = ok ? 200 : 401
      const id = new URL(req.url, 'http://x').searchParams.get('id')
      return res.end(JSON.stringify(ok && id === `eq.${EXPENSE}` ? [{ description: 'Taco Tuesday', amount_cents: 10500, paid_by: 'anthony' }] : []))
    }
    if (req.url.startsWith('/rest/v1/expense_shares')) {
      res.statusCode = ok ? 200 : 401
      return res.end(JSON.stringify(['juan', 'anthony', 'rania'].map((u) => ({ user_id: u, share_cents: 3500 }))))
    }
    if (req.url.startsWith('/rest/v1/polls')) {
      res.statusCode = ok ? 200 : 401
      const id = new URL(req.url, 'http://x').searchParams.get('id')
      return res.end(JSON.stringify(ok && id === 'eq.33333333-3333-3333-3333-333333333333'
        ? [{ question: 'Fix the washer?', options: ['Fix it', 'Call maintenance'], status: 'open' }]
        : []))
    }
    if (req.url.startsWith('/rest/v1/votes')) {
      res.statusCode = ok ? 200 : 401
      return res.end(JSON.stringify([{ option_index: 1 }, { option_index: 1 }, { option_index: 0 }]))
    }
    res.statusCode = 404
    res.end('{}')
  })
  gemini = await listen((req, res) => {
    const model = decodeURIComponent(req.url.split('/models/')[1].split(':')[0])
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      geminiCalls.push({ model, key: req.headers['x-goog-api-key'], url: req.url, body: raw })
      const behavior = geminiBehavior[model] ?? { status: 500, body: {} }
      res.statusCode = behavior.status
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(behavior.body))
    })
  })
  api = await listen(createApp())

  process.env.VITE_SUPABASE_URL = urlOf(supabase)
  process.env.VITE_SUPABASE_ANON_KEY = 'sb_publishable_test_key'
  process.env.GEMINI_BASE_URL = urlOf(gemini)
  process.env.GEMINI_API_KEY = 'test-key'
  process.env.GEMINI_MODEL = 'model-a'
  process.env.GEMINI_MODEL_FALLBACK = 'model-b'
})

after(() => {
  for (const s of [supabase, gemini, api]) s.close()
})

const aiReply = (obj) => ({ status: 200, body: { candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] } })

async function parse(text, token = 'good') {
  const res = await fetch(`${urlOf(api)}/api/parse-expense`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ text }),
  })
  return { status: res.status, body: await res.json() }
}

test('rejects a request with no login token', async () => {
  const r = await parse('I paid $5 for milk', null)
  assert.equal(r.status, 401)
  assert.equal(geminiCalls.length, 0)
})

test('rejects a bad token before any AI call', async () => {
  const r = await parse('I paid $5 for milk', 'bad')
  assert.equal(r.status, 401)
  assert.equal(geminiCalls.length, 0)
})

test('rejects empty and over-long text', async () => {
  assert.equal((await parse('   ')).status, 400)
  assert.equal((await parse('x'.repeat(501))).status, 400)
})

test('AI path: valid answer is normalized and unknown names are reported', async () => {
  geminiCalls.length = 0
  geminiBehavior = {
    'model-a': aiReply({
      amount: 63,
      payer: 'me',
      category: 'groceries',
      description: 'Kroger groceries',
      participants: ['me', 'Anthony', 'Rania', 'Taylor'],
    }),
  }
  const r = await parse('I paid $63 at Kroger, split between me, Anthony, and Rania')
  assert.equal(r.status, 200)
  assert.equal(r.body.source, 'ai')
  assert.equal(r.body.parsed.amountCents, 6300)
  assert.equal(r.body.parsed.paidBy, 'juan')
  assert.deepEqual(r.body.parsed.participantIds.sort(), ['anthony', 'juan', 'rania'])
  assert.deepEqual(r.body.parsed.unknownNames, ['Taylor'])
  assert.equal(geminiCalls[0].key, 'test-key')
})

test('AI result with a bad category or amount is cleaned up', async () => {
  geminiBehavior = {
    'model-a': aiReply({ amount: -4, payer: 'Nobody', category: 'spaceships', description: '', participants: [] }),
  }
  const r = await parse('something odd')
  assert.equal(r.body.source, 'ai')
  assert.equal(r.body.parsed.amountCents, null)
  assert.equal(r.body.parsed.category, 'other')
  assert.equal(r.body.parsed.paidBy, 'juan')
  assert.equal(r.body.parsed.participantIds.length, 3)
})

test('a 429 on the first model retries once with the fallback model', async () => {
  geminiCalls.length = 0
  geminiBehavior = {
    'model-a': { status: 429, body: {} },
    'model-b': aiReply({ amount: 10, payer: 'Juan', category: 'dining', description: 'Pizza', participants: ['Juan'] }),
  }
  const r = await parse('I paid $10 for pizza')
  assert.equal(r.body.source, 'ai')
  assert.deepEqual(geminiCalls.map((c) => c.model), ['model-a', 'model-b'])
})

test('both models failing falls back to the basic parser', async () => {
  geminiCalls.length = 0
  geminiBehavior = { 'model-a': { status: 429, body: {} }, 'model-b': { status: 500, body: {} } }
  const r = await parse('I paid $63 at Kroger, split between me, Anthony, and Rania')
  assert.equal(r.status, 200)
  assert.equal(r.body.source, 'basic')
  assert.equal(r.body.parsed.amountCents, 6300)
  assert.equal(geminiCalls.length, 2)
})

test('garbage from the model falls back to the basic parser', async () => {
  geminiBehavior = { 'model-a': { status: 200, body: { candidates: [{ content: { parts: [{ text: 'not json at all' }] } }] } }, 'model-b': { status: 200, body: {} } }
  const r = await parse('I paid $20 for dinner')
  assert.equal(r.body.source, 'basic')
  assert.equal(r.body.parsed.amountCents, 2000)
})

test('a missing Gemini key skips AI and uses the basic parser', async () => {
  geminiCalls.length = 0
  const saved = process.env.GEMINI_API_KEY
  delete process.env.GEMINI_API_KEY
  const r = await parse('I paid $15 for coffee')
  process.env.GEMINI_API_KEY = saved
  assert.equal(r.body.source, 'basic')
  assert.equal(geminiCalls.length, 0)
})

test('health endpoint never exposes the key', async () => {
  const res = await fetch(`${urlOf(api)}/api/health`)
  const text = await res.text()
  assert.ok(!text.includes('test-key'))
  assert.equal(JSON.parse(text).geminiKeySet, true)
})

// ---- receipt endpoint ----
async function postReceipt(body, token = 'good') {
  const res = await fetch(`${urlOf(api)}/api/parse-receipt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() }
}

test('receipt: needs login and a real image type', async () => {
  geminiCalls.length = 0
  assert.equal((await postReceipt({ mimeType: 'image/png', data: 'AAAA' }, null)).status, 401)
  assert.equal((await postReceipt({ mimeType: 'application/pdf', data: 'AAAA' })).status, 400)
  assert.equal((await postReceipt({ mimeType: 'image/png', data: '' })).status, 400)
  assert.equal((await postReceipt({ mimeType: 'image/png', data: 'A'.repeat(7000001) })).status, 400)
  assert.equal(geminiCalls.length, 0)
})

test('receipt: AI path returns items in cents', async () => {
  geminiBehavior = {
    'model-a': aiReply({
      merchant: 'Cafe',
      items: [{ name: 'Latte', price: 4.5 }, { name: 'Muffin', price: 3.25 }],
      tax: 0.62,
      tip: 1,
      total: 9.37,
    }),
  }
  const r = await postReceipt({ mimeType: 'image/png', data: 'AAAA' })
  assert.equal(r.status, 200)
  assert.equal(r.body.source, 'ai')
  assert.equal(r.body.parsed.totalCents, 937)
  assert.equal(r.body.parsed.items.length, 2)
})

test('receipt: AI failure reports unavailable instead of crashing', async () => {
  geminiBehavior = { 'model-a': { status: 429, body: {} }, 'model-b': { status: 500, body: {} } }
  const r = await postReceipt({ mimeType: 'image/png', data: 'AAAA' })
  assert.equal(r.status, 200)
  assert.equal(r.body.source, 'unavailable')
})

// ---- poll suggestion endpoint ----
const POLL = '33333333-3333-3333-3333-333333333333'
async function suggest(body, token = 'good') {
  const res = await fetch(`${urlOf(api)}/api/suggest-resolution`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() }
}

test('suggestion: needs login, a valid id, and an existing poll', async () => {
  geminiCalls.length = 0
  assert.equal((await suggest({ pollId: POLL }, null)).status, 401)
  assert.equal((await suggest({ pollId: "x'; drop table polls" })).status, 400)
  assert.equal((await suggest({})).status, 400)
  assert.equal((await suggest({ pollId: '55555555-5555-5555-5555-555555555555' })).status, 404)
  assert.equal(geminiCalls.length, 0)
})

test('suggestion: AI path returns a short recommendation', async () => {
  geminiBehavior = { 'model-a': aiReply({ recommendation: 'Call maintenance, since most of you prefer that.' }) }
  const r = await suggest({ pollId: POLL })
  assert.equal(r.status, 200)
  assert.equal(r.body.source, 'ai')
  assert.match(r.body.suggestion, /maintenance/)
})

test('suggestion: AI failure gives the rule-based message', async () => {
  geminiBehavior = { 'model-a': { status: 429, body: {} }, 'model-b': { status: 500, body: {} } }
  const r = await suggest({ pollId: POLL })
  assert.equal(r.status, 200)
  assert.equal(r.body.source, 'basic')
  assert.match(r.body.suggestion, /Call maintenance/)
})

async function dispute(body, token = 'good') {
  const res = await fetch(`${urlOf(api)}/api/suggest-dispute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() }
}

test('dispute: needs login, a valid reason and an existing expense', async () => {
  geminiCalls.length = 0
  assert.equal((await dispute({ expenseId: EXPENSE, reason: 'not_mine' }, null)).status, 401)
  assert.equal((await dispute({ expenseId: EXPENSE, reason: 'nonsense' })).status, 400)
  assert.equal((await dispute({ expenseId: 'bad id', reason: 'not_mine' })).status, 400)
  assert.equal((await dispute({ expenseId: '55555555-5555-5555-5555-555555555555', reason: 'not_mine' })).status, 404)
  assert.equal(geminiCalls.length, 0)
})

test('dispute: AI path returns a suggestion', async () => {
  geminiBehavior = { 'model-a': aiReply({ suggestion: 'Remove yourself and split $105.00 between the other 2: $52.50 each.' }) }
  const r = await dispute({ expenseId: EXPENSE, reason: 'not_mine', note: 'I was away' })
  assert.equal(r.status, 200)
  assert.equal(r.body.source, 'ai')
  assert.match(r.body.suggestion, /52\.50/)
})

test('dispute: AI unavailable gives the rule-based suggestion with exact numbers', async () => {
  geminiBehavior = { 'model-a': { status: 429, body: {} }, 'model-b': { status: 500, body: {} } }
  const r = await dispute({ expenseId: EXPENSE, reason: 'not_mine' })
  assert.equal(r.status, 200)
  assert.equal(r.body.source, 'basic')
  assert.match(r.body.suggestion, /remove you from this expense and split \$105\.00 between the other 2: \$52\.50 each/)
})

// ---- hardening ----
test('malformed JSON gets a clear 400, not a 500', async () => {
  const res = await fetch(`${urlOf(api)}/api/parse-expense`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer good' },
    body: '{not json',
  })
  assert.equal(res.status, 400)
  assert.match((await res.json()).error, /valid JSON/)
})

test('CORS: localhost origins are allowed, other websites are not', async () => {
  const ok = await fetch(`${urlOf(api)}/api/health`, { headers: { Origin: 'http://localhost:5173' } })
  assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  const bad = await fetch(`${urlOf(api)}/api/health`, { headers: { Origin: 'https://evil.example' } })
  assert.equal(bad.headers.get('access-control-allow-origin'), null)
})

// ---- AI_DISABLED and key styles ----
test('AI_DISABLED=true skips Gemini and uses the basic parser', async () => {
  geminiCalls.length = 0
  geminiBehavior = { 'model-a': aiReply({ amount: 1, payer: 'Juan', category: 'other', description: 'x', participants: ['Juan'] }) }
  process.env.AI_DISABLED = 'true'
  const r = await parse('I paid $15 for coffee')
  const health = await (await fetch(`${urlOf(api)}/api/health`)).json()
  delete process.env.AI_DISABLED
  assert.equal(r.body.source, 'basic')
  assert.equal(geminiCalls.length, 0)
  assert.equal(health.aiDisabled, true)
  assert.equal(health.aiActive, false)
})

test('a secret key in the browser-key variable is refused by the server', async () => {
  const saved = process.env.VITE_SUPABASE_ANON_KEY
  process.env.VITE_SUPABASE_ANON_KEY = 'sb_secret_should_not_be_here'
  const r = await parse('I paid $5 for milk')
  process.env.VITE_SUPABASE_ANON_KEY = saved
  assert.equal(r.status, 503)
})

test('the SDK sends the key in a header and never in the URL', async () => {
  geminiBehavior = { 'model-a': aiReply({ amount: 2, payer: 'Juan', category: 'other', description: 'x', participants: ['Juan'] }) }
  geminiCalls.length = 0
  await parse('I paid $2 for gum')
  assert.equal(geminiCalls[0].key, 'test-key')
})

test('request format: JSON output config, schema, and inline image data reach Gemini', async () => {
  geminiCalls.length = 0
  geminiBehavior = { 'model-a': aiReply({ items: [{ name: 'Tea', price: 3 }], tax: 0, tip: 0, total: 3 }) }
  await postReceipt({ mimeType: 'image/png', data: 'QUJD' })
  const sent = JSON.parse(geminiCalls[0].body)
  assert.equal(sent.generationConfig.responseMimeType, 'application/json')
  assert.equal(sent.generationConfig.responseSchema.type, 'OBJECT')
  const parts = sent.contents[0].parts
  assert.ok(parts.some((p) => p.inlineData?.mimeType === 'image/png' && p.inlineData?.data === 'QUJD'))
  assert.ok(parts.some((p) => typeof p.text === 'string'))
  assert.ok(!geminiCalls[0].url.includes('test-key'), 'key must not be in the URL')
})
