import { NavLink } from 'react-router-dom'
import { CartIcon, HomeIcon, ListIcon, MenuIcon, PlusIcon } from './icons.jsx'

// Floating tab bar: Home, Expenses, +, Shopping, More. Icons only. The active tab is a white circle.
export default function TabBar({ moreActive, expensesActive }) {
  const tab = ({ to, label, Icon, end, active }) => (
    <NavLink key={to} to={to} end={end} aria-label={label} className={({ isActive }) => `tab ${(active ?? isActive) ? 'active' : ''}`}>
      <Icon size={22} />
    </NavLink>
  )
  return (
    <nav className="tabbar" aria-label="Main">
      {tab({ to: '/', label: 'Home', Icon: HomeIcon, end: true })}
      {tab({ to: '/expenses', label: 'Expenses', Icon: ListIcon, active: expensesActive })}
      <NavLink to="/add" className="tab-add" aria-label="Add">
        <PlusIcon size={24} />
      </NavLink>
      {tab({ to: '/shopping', label: 'Shopping', Icon: CartIcon })}
      {tab({ to: '/more', label: 'More', Icon: MenuIcon, active: moreActive })}
    </nav>
  )
}
