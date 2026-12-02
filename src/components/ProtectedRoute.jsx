import { Navigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { supabaseConfigured } from '../lib/supabase.js'

export default function ProtectedRoute({ children }) {
  const { session, loading, household, profileError, signOut } = useAuth()

  if (!supabaseConfigured) return <Navigate to="/login" replace />
  if (loading) return <div className="screen"><div className="page narrow muted">Loading…</div></div>
  if (!session) return <Navigate to="/login" replace />

  if (!household) {
    return (
      <div className="screen">
      <div className="page narrow">
        <div className="card error-card">
          <h1>No household found</h1>
          <p>{profileError || 'This account is not part of a household.'}</p>
          <button className="btn" onClick={signOut}>
            Log out
          </button>
        </div>
      </div>
      </div>
    )
  }
  return children
}
