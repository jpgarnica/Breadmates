import { NavLink } from 'react-router-dom'
import { CartIcon, HomeIcon, ListIcon, MenuIcon, PlusIcon } from './icons.jsx'

// Bottom tab bar: Home, Expenses, a big "+" in the middle, Shopping, More.
export default function TabBar({ onAdd, onMore, moreActive, addOpen }) {
  const tab = ({ to, label, Icon, end }) => (
    <NavLink key={to} to={to} end={end} className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
      <Icon />
      <span>{label}</span>
    </NavLink>
  )
  return (
    <nav className="tabbar" aria-label="Main">
      {tab({ to: '/', label: 'Home', Icon: HomeIcon, end: true })}
      {tab({ to: '/expenses', label: 'Expenses', Icon: ListIcon })}
      <button type="button" className="tab-add" onClick={onAdd} aria-label="Add an expense" aria-haspopup="dialog" aria-expanded={addOpen}>
        <PlusIcon size={30} />
      </button>
      {tab({ to: '/shopping', label: 'Shopping', Icon: CartIcon })}
      <button type="button" className={`tab ${moreActive ? 'active' : ''}`} onClick={onMore} aria-haspopup="dialog">
        <MenuIcon />
        <span>More</span>
      </button>
    </nav>
  )
}
