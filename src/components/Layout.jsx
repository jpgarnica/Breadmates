import { Outlet, useLocation } from 'react-router-dom'
import TabBar from './TabBar.jsx'
import { HouseholdSync } from '../lib/household.jsx'

// Screens without the floating tab bar.
const NO_TABBAR = ['/add', '/receipts']
const hidesBar = (path) => NO_TABBAR.includes(path) || path.startsWith('/messages')
const MORE_PATHS = ['/more', '/votes', '/fund']

export default function Layout() {
  const { pathname } = useLocation()
  const showBar = !hidesBar(pathname)
  return (
    <div className="app-layout">
      <HouseholdSync />
      <main className="screen">
        <Outlet />
      </main>
      {showBar && <TabBar moreActive={MORE_PATHS.includes(pathname)} expensesActive={pathname === '/expenses' || pathname === '/reminders'} />}
    </div>
  )
}
