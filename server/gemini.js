// Calls Gemini through the official @google/genai SDK, from the server only. The key never reaches the browser.
// Tries GEMINI_MODEL, then GEMINI_MODEL_FALLBACK once, then gives up so the caller can use its non-AI path.
import { GoogleGenAI } from '@google/genai'

// AI_DISABLED=true in .env forces the non-AI path, so the fallback can be rehearsed on purpose.
export const aiDisabled = () => String(process.env.AI_DISABLED ?? '').trim().toLowerCase() === 'true'

export function geminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY) && !aiDisabled()
}

export function geminiModels() {
  const list = [process.env.GEMINI_MODEL || 'gemini-2.5-flash', process.env.GEMINI_MODEL_FALLBACK || 'gemini-2.5-flash-lite']
  return [...new Set(list)]
}

function client() {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      timeout: 25000,
      retryOptions: { attempts: 1 }, // one try per model. The fallback model is our retry.
      ...(process.env.GEMINI_BASE_URL ? { baseUrl: process.env.GEMINI_BASE_URL } : {}),
    },
  })
}

// One call to one model. `parts` are SDK parts: { text } or { inlineData: { mimeType, data } }.
// `schema` uses the SDK's Type names (OBJECT, STRING, ...). Returns the parsed JSON.
export async function callModel(model, { parts, schema }) {
  const response = await client().models.generateContent({
    model,
    contents: [{ role: 'user', parts }],
    config: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.1 },
  })
  const text = response.text ?? ''
  if (!text.trim()) throw new Error(`Gemini ${model} returned no text`)
  return JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''))
}

// Returns { json, model }. Throws if AI is off, the key is missing, or both models fail.
export async function generateJson({ parts, schema }) {
  if (aiDisabled()) throw new Error('AI_DISABLED is true')
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set')
  let lastError
  for (const model of geminiModels()) {
    try {
      return { json: await callModel(model, { parts, schema }), model }
    } catch (err) {
      lastError = err
    }
  }
  throw lastError
}
