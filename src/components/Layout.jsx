import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { APP_NAME } from '../config/app.js'
import { useAuth } from '../lib/auth.jsx'
import Avatar from './Avatar.jsx'
import { BellIcon, ChevronIcon, LogoutIcon, PencilIcon, PiggyIcon, ReceiptIcon, ScanIcon, TypeIcon, VoteIcon } from './icons.jsx'
import Sheet from './Sheet.jsx'
import TabBar from './TabBar.jsx'

// Pages that live behind the "More" tab.
const MORE_PATHS = ['/reminders', '/votes', '/fund', '/receipts']

const ADD_OPTIONS = [
  { key: 'type', title: 'Type it', hint: 'Say what you paid in one sentence', Icon: TypeIcon, to: '/expenses', open: 'type' },
  { key: 'scan', title: 'Scan receipt', hint: 'Snap it, then drag items to people', Icon: ScanIcon, to: '/receipts' },
  { key: 'manual', title: 'Add manually', hint: 'Fill in the details yourself', Icon: PencilIcon, to: '/expenses', open: 'manual' },
]

const MORE_LINKS = [
  { to: '/reminders', title: 'Bills and Reminders', Icon: BellIcon },
  { to: '/votes', title: 'Votes', Icon: VoteIcon },
  { to: '/fund', title: 'Emergency Fund', Icon: PiggyIcon },
  { to: '/receipts', title: 'Receipts', Icon: ReceiptIcon },
]

export default function Layout() {
  const { me, userId, household, signOut } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [sheet, setSheet] = useState(null) // null | 'add' | 'more'
  const scroller = useRef(null)

  // New page, start at the top.
  useEffect(() => {
    scroller.current?.scrollTo(0, 0)
  }, [pathname])

  const close = () => setSheet(null)
  const go = (to, open) => {
    close()
    navigate(to, open ? { state: { open } } : undefined)
  }

  async function handleSignOut() {
    close()
    await signOut()
    navigate('/login')
  }

  const name = me?.display_name ?? 'Signed in'

  return (
    <div className="app-layout">
      <header className="app-header">
        <div className="wordmark">{APP_NAME}</div>
        <button type="button" className="header-avatar" onClick={() => setSheet('more')} aria-label={`${name}, open menu`}>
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
          {ADD_OPTIONS.map(({ key, title, hint, Icon, to, open }) => (
            <button key={key} type="button" className="sheet-option" onClick={() => go(to, open)}>
              <span className="sheet-option-icon">
                <Icon />
              </span>
              <span className="sheet-option-text">
                <strong>{title}</strong>
                <small>{hint}</small>
              </span>
              <ChevronIcon className="chev" size={20} />
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={sheet === 'more'} onClose={close} label="Menu">
        <div className="more-head">
          <Avatar userId={userId} name={me?.display_name} size={56} />
          <div>
            <div className="more-name">{name}</div>
            <div className="more-house">{household?.name ?? 'No household'}</div>
          </div>
        </div>
        <div className="menu-list">
          {MORE_LINKS.map(({ to, title, Icon }) => (
            <button key={to} type="button" className="menu-item" onClick={() => go(to)}>
              <Icon />
              <span>{title}</span>
              <ChevronIcon className="chev" size={20} />
            </button>
          ))}
          <button type="button" className="menu-item danger" onClick={handleSignOut}>
            <LogoutIcon />
            <span>Log out</span>
          </button>
        </div>
      </Sheet>
    </div>
  )
}
