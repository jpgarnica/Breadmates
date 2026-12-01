// Calls the Gemini REST API from the server only. The key never reaches the browser.
// Tries GEMINI_MODEL, then GEMINI_MODEL_FALLBACK once, then gives up so the caller can use its non-AI path.

export function geminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY)
}

function modelList() {
  const list = [process.env.GEMINI_MODEL || 'gemini-2.5-flash', process.env.GEMINI_MODEL_FALLBACK || 'gemini-2.5-flash-lite']
  return [...new Set(list)]
}

async function callModel(model, { parts, schema }) {
  const base = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com'
  const res = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.1 },
    }),
    signal: AbortSignal.timeout(25000),
  })
  if (!res.ok) throw new Error(`Gemini ${model} returned HTTP ${res.status}`)
  const body = await res.json()
  const text = body?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  if (!text.trim()) throw new Error(`Gemini ${model} returned no text`)
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  return JSON.parse(cleaned)
}

// Returns { json, model }. Throws if the key is missing or both models fail.
export async function generateJson({ parts, schema }) {
  if (!geminiConfigured()) throw new Error('GEMINI_API_KEY is not set')
  let lastError
  for (const model of modelList()) {
    try {
      return { json: await callModel(model, { parts, schema }), model }
    } catch (err) {
      lastError = err
    }
  }
  throw lastError
}
