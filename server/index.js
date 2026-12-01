import 'dotenv/config'
import express from 'express'
import cors from 'cors'

const app = express()
app.use(cors())
app.use(express.json({ limit: '8mb' }))

app.get('/api/health', (req, res) => {
  res.json({ ok: true, geminiKeySet: Boolean(process.env.GEMINI_API_KEY) })
})

const port = process.env.PORT || 3001
app.listen(port, () => console.log(`API server on http://localhost:${port}`))
