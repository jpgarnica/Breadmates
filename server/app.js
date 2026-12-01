import cors from 'cors'
import express from 'express'
import { parseExpense } from './expenseParse.js'
import { geminiConfigured } from './gemini.js'
import { HttpError, route } from './http.js'
import { parseReceipt } from './receiptParse.js'
import { suggestResolution } from './suggestResolution.js'
import { authenticate } from './supabaseAuth.js'

export function createApp() {
  const app = express()
  app.use(cors())
  app.use(express.json({ limit: '8mb' }))

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, geminiKeySet: geminiConfigured() })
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

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err instanceof HttpError ? err.status : 500
    if (status === 500) console.error(err)
    res.status(status).json({ error: status === 500 ? 'Something went wrong on the server.' : err.message })
  })

  return app
}
