import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'

const NAV = [
  ['/', 'Dashboard'],
  ['/expenses', 'Expenses'],
  ['/receipts', 'Receipts'],
  ['/shopping', 'Shopping'],
  ['/reminders', 'Reminders'],
  ['/votes', 'Votes'],
  ['/fund', 'Emergency Fund'],
]

export default function Layout() {
  const { me, household, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <div className="brand">RoomSplit</div>
          <div className="muted">{household?.name ?? 'No household'}</div>
        </div>
        <div className="topbar-right">
          <span className="who">{me?.display_name ?? 'Signed in'}</span>
          <button className="btn" onClick={handleSignOut}>
            Log out
          </button>
        </div>
      </header>
      <nav className="nav" aria-label="Main">
        {NAV.map(([to, label]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
            {label}
          </NavLink>
        ))}
      </nav>
      <main className="page">
        <Outlet />
      </main>
    </div>
  )
}
