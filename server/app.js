import cors from 'cors'
import express from 'express'
import { parseExpense } from './expenseParse.js'
import { geminiConfigured } from './gemini.js'
import { HttpError, route } from './http.js'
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

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err instanceof HttpError ? err.status : 500
    if (status === 500) console.error(err)
    res.status(status).json({ error: status === 500 ? 'Something went wrong on the server.' : err.message })
  })

  return app
}
