import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { APP_NAME } from '../config/app.js'
import { useAuth } from '../lib/auth.jsx'
import { DEMO_MODE, DEMO_NAMES, DEMO_PASSWORD, demoEmail } from '../lib/demoUsers.js'
import AddExpenseSheets from './AddExpenseSheets.jsx'
import Avatar from './Avatar.jsx'
import { BellIcon, ChevronIcon, LogoutIcon, PencilIcon, PiggyIcon, ReceiptIcon, ScanIcon, TypeIcon, VoteIcon } from './icons.jsx'
import Sheet from './Sheet.jsx'
import TabBar from './TabBar.jsx'
import { useToast } from './Toast.jsx'

// Pages that live behind the "More" tab (features only).
const MORE_PATHS = ['/reminders', '/votes', '/fund', '/receipts']

const ADD_OPTIONS = [
  { key: 'type', title: 'Type it', hint: 'Say what you paid in one sentence', Icon: TypeIcon, to: null, open: 'type' },
  { key: 'scan', title: 'Scan receipt', hint: 'Snap it, then pick who shared what', Icon: ScanIcon, to: '/receipts' },
  { key: 'manual', title: 'Add manually', hint: 'Fill in the details yourself', Icon: PencilIcon, to: null, open: 'manual' },
]

// More is for features only. Your profile, switching roommates and logging out live under your avatar.
const MORE_LINKS = [
  { to: '/reminders', title: 'Bills and calendar', hint: 'Who has paid, due dates', Icon: BellIcon },
  { to: '/votes', title: 'Polls', hint: 'Decide household questions', Icon: VoteIcon },
  { to: '/fund', title: 'Emergency fund', hint: 'Goal and contributions', Icon: PiggyIcon },
  { to: '/receipts', title: 'Receipts', hint: 'Scan and split a receipt', Icon: ReceiptIcon },
]

export default function Layout() {
  const { me, userId, household, signIn, signOut } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const toast = useToast()
  const [sheet, setSheet] = useState(null) // null | 'add' | 'more' | 'profile'
  const [switching, setSwitching] = useState(false)
  const [busyName, setBusyName] = useState('')
  const scroller = useRef(null)

  // New page, start at the top.
  useEffect(() => {
    scroller.current?.scrollTo(0, 0)
  }, [pathname])

  const close = () => {
    setSheet(null)
    setSwitching(false)
  }
  const go = (to) => {
    close()
    navigate(to)
  }
  // 'type' and 'manual' open their own sheet right here, so + is the only way to add an expense.
  const choose = ({ to, open }) => (to ? go(to) : setSheet(open))

  async function handleSignOut() {
    close()
    await signOut()
    navigate('/login')
  }

  // Switch to another roommate in one tap, using the shared sign-in password.
  async function switchTo(name) {
    if (name === me?.display_name) return close()
    setBusyName(name)
    try {
      await signIn(demoEmail(name), DEMO_PASSWORD)
      close()
      navigate('/')
    } catch (err) {
      toast.show(err.message || 'Could not switch roommate.', 'error')
    } finally {
      setBusyName('')
    }
  }

  const name = me?.display_name ?? 'Signed in'
  const houseLine = household ? `${household.name}${household.unit ? ` · Unit ${household.unit}` : ''}` : ''
  const canSwitch = DEMO_MODE && Boolean(DEMO_PASSWORD)

  return (
    <div className="app-layout">
      <header className="app-header">
        <div className="header-title">
          <div className="wordmark">{APP_NAME}</div>
          {houseLine && <div className="house-line">{houseLine}</div>}
        </div>
        <button type="button" className="header-avatar" onClick={() => setSheet('profile')} aria-label={`${name}, open profile`} aria-haspopup="dialog">
          <Avatar userId={userId} name={me?.display_name} size={36} />
        </button>
      </header>

      <main className="screen" ref={scroller}>
        <div className="page">
          <Outlet />
        </div>
      </main>

      <TabBar
        onAdd={() => setSheet('add')}
        onMore={() => setSheet('more')}
        moreActive={sheet === 'more' || MORE_PATHS.includes(pathname)}
        addOpen={sheet === 'add'}
      />

      <Sheet open={sheet === 'add'} onClose={close} label="Add an expense">
        <h2 className="sheet-title">Add an expense</h2>
        <div className="sheet-options">
          {ADD_OPTIONS.map((opt) => {
            const { key, title, hint, Icon } = opt
            return (
            <button key={key} type="button" className="sheet-option" onClick={() => choose(opt)}>
              <span className="sheet-option-icon">
                <Icon />
              </span>
              <span className="sheet-option-text">
                <strong>{title}</strong>
                <small>{hint}</small>
              </span>
              <ChevronIcon className="chev" size={20} />
            </button>
            )
          })}
        </div>
      </Sheet>

      <AddExpenseSheets mode={sheet === 'type' || sheet === 'manual' ? sheet : null} onClose={close} />

      <Sheet open={sheet === 'more'} onClose={close} label="More">
        <h2 className="sheet-title">More</h2>
        <div className="menu-list">
          {MORE_LINKS.map(({ to, title, hint, Icon }) => (
            <button key={to} type="button" className="menu-item" onClick={() => go(to)}>
              <Icon />
              <span className="menu-text">
                <span>{title}</span>
                <small>{hint}</small>
              </span>
              <ChevronIcon className="chev" size={20} />
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={sheet === 'profile'} onClose={close} label="Profile">
        <div className="more-head">
          <Avatar userId={userId} name={me?.display_name} size={56} />
          <div>
            <div className="more-name">{name}</div>
            <div className="more-house">{houseLine || 'No household'}</div>
          </div>
        </div>
        <div className="menu-list">
          {canSwitch && (
            <>
              <button type="button" className="menu-item" aria-expanded={switching} onClick={() => setSwitching((s) => !s)}>
                <span className="menu-text">
                  <span>Switch roommate (demo)</span>
                </span>
                <ChevronIcon className={`chev ${switching ? 'open' : ''}`} size={20} />
              </button>
              {switching && (
                <div className="switch-list">
                  {DEMO_NAMES.map((n) => (
                    <button key={n} type="button" className={`switch-chip ${n === me?.display_name ? 'on' : ''}`} disabled={Boolean(busyName)} onClick={() => switchTo(n)}>
                      <Avatar name={n} size={32} />
                      {busyName === n ? 'Switching…' : n}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <button type="button" className="menu-item danger" onClick={handleSignOut}>
            <LogoutIcon />
            <span>Log out</span>
          </button>
        </div>
      </Sheet>
    </div>
  )
}
