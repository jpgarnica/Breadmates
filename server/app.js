import cors from 'cors'
import express from 'express'
import { parseExpense } from './expenseParse.js'
import { aiDisabled, geminiConfigured } from './gemini.js'
import { HttpError, route } from './http.js'
import { parseReceipt } from './receiptParse.js'
import { suggestDispute } from './suggestDispute.js'
import { suggestResolution } from './suggestResolution.js'
import { authenticate } from './supabaseAuth.js'

export function createApp() {
  const app = express()
  // Only the local Vite dev server (and tools without an Origin header, like tests) may call the API.
  app.use(cors({ origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/] }))
  app.use(express.json({ limit: '8mb' }))

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, geminiKeySet: Boolean(process.env.GEMINI_API_KEY), aiDisabled: aiDisabled(), aiActive: geminiConfigured() })
  })

  app.post(
    '/api/parse-expense',
    route(async (req, res) => {
      const { user, members } = await authenticate(req)
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
      if (!text) throw new HttpError(400, 'Type what you paid for first.')
      if (text.length > 500) throw new HttpError(400, 'That message is too long. Keep it under 500 characters.')
      res.json(await parseExpense({ text, members, meId: user.id }))
    })
  )

  app.post(
    '/api/parse-receipt',
    route(async (req, res) => {
      await authenticate(req)
      const { mimeType, data } = req.body ?? {}
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) {
        throw new HttpError(400, 'Upload a PNG, JPEG or WebP image.')
      }
      if (typeof data !== 'string' || data.length === 0) throw new HttpError(400, 'No image was sent.')
      if (data.length > 7000000) throw new HttpError(400, 'That image is too large. Use one under 5 MB.')
      res.json(await parseReceipt({ mimeType, data }))
    })
  )

  app.post(
    '/api/suggest-resolution',
    route(async (req, res) => {
      const { token, members } = await authenticate(req)
      res.json(await suggestResolution({ pollId: req.body?.pollId, token, memberCount: members.length }))
    })
  )

  app.post(
    '/api/suggest-dispute',
    route(async (req, res) => {
      const { user, token, members } = await authenticate(req)
      const { expenseId, reason, note } = req.body ?? {}
      res.json(await suggestDispute({ expenseId, reason, note, token, user, members }))
    })
  )

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    let status = err instanceof HttpError ? err.status : 500
    let message = err.message
    if (err.type === 'entity.parse.failed') [status, message] = [400, 'The request was not valid JSON.']
    if (err.type === 'entity.too.large') [status, message] = [413, 'That upload is too large.']
    if (status === 500) {
      console.error(err)
      message = 'Something went wrong on the server.'
    }
    res.status(status).json({ error: message })
  })

  return app
}
