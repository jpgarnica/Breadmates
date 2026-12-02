import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import Avatar from '../components/Avatar.jsx'
import { APP_NAME, APP_TAGLINE } from '../config/app.js'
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
      <div className="login">
        <div className="login-brand">
          <div className="logo-mark" aria-hidden="true">
            {APP_NAME.charAt(0)}
          </div>
          <h1>{APP_NAME}</h1>
          <p className="muted">{APP_TAGLINE}</p>
        </div>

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

        <form className="stack" onSubmit={onSubmit}>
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
          <button className="btn primary big" type="submit" disabled={busy || !supabaseConfigured}>
            {busy ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        {DEMO_MODE && (
          <div className="stack">
            <div className="section-title">Quick sign in</div>
            <div className="chip-grid">
              {DEMO_NAMES.map((name) => (
                <button
                  key={name}
                  type="button"
                  className="chip-btn"
                  disabled={busy || !supabaseConfigured || !DEMO_PASSWORD}
                  onClick={() => attempt(demoEmail(name), DEMO_PASSWORD)}
                >
                  <Avatar name={name} size={36} />
                  {name}
                </button>
              ))}
            </div>
            {!DEMO_PASSWORD && <p className="muted">Quick sign in is off until the shared password is set in .env (see the README).</p>}
          </div>
        )}
      </div>
    </div>
  )
}
