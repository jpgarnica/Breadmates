import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { APP_NAME } from '../config/app.js'
import { useAuth } from '../lib/auth.jsx'
import { supabaseConfigError, supabaseConfigured } from '../lib/supabase.js'
import { DEMO_MODE, DEMO_NAMES, DEMO_PASSWORD, demoEmail } from '../lib/demoUsers.js'

export default function Login() {
  const { session, household, signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (session && household) return <Navigate to="/" replace />

  async function attempt(emailValue, passwordValue) {
    setError('')
    if (!emailValue.trim() || !passwordValue) {
      setError('Enter your email and password.')
      return
    }
    setBusy(true)
    try {
      await signIn(emailValue.trim(), passwordValue)
      navigate('/')
    } catch (err) {
      setError(err.message || 'Login failed.')
    } finally {
      setBusy(false)
    }
  }

  function onSubmit(event) {
    event.preventDefault()
    attempt(email, password)
  }

  return (
    <div className="screen">
    <div className="page narrow">
      <h1>{APP_NAME}</h1>
      <p className="muted">Shared expenses for roommates. Class prototype with fictional data.</p>

      {!supabaseConfigured && (
        <div className="card error-card">
          <strong>Supabase is not set up yet.</strong>
          <p>{supabaseConfigError}</p>
          <p>
            Copy <code>.env.example</code> to <code>.env</code>, fill in the Supabase values, and restart the app. Run{' '}
            <code>npm run doctor</code> to check them.
          </p>
        </div>
      )}

      <form className="card stack" onSubmit={onSubmit}>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error && <div className="alert error">{error}</div>}
        <button className="btn primary" type="submit" disabled={busy || !supabaseConfigured}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>

      {DEMO_MODE && (
        <div className="card stack">
          <strong>Demo mode: log in as</strong>
          <div className="row wrap">
            {DEMO_NAMES.map((name) => (
              <button
                key={name}
                className="btn"
                disabled={busy || !supabaseConfigured || !DEMO_PASSWORD}
                onClick={() => attempt(demoEmail(name), DEMO_PASSWORD)}
              >
                {name}
              </button>
            ))}
          </div>
          {!DEMO_PASSWORD && <p className="muted">Set DEMO_PASSWORD in .env to enable one-click login.</p>}
        </div>
      )}
    </div>
    </div>
  )
}
