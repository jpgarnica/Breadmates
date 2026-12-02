import { NavLink } from 'react-router-dom'
import { CartIcon, HomeIcon, ListIcon, MenuIcon, PlusIcon } from './icons.jsx'

// Bottom tab bar: five equal columns. Home, Expenses, a raised "+" in the middle, Shopping, More.
export default function TabBar({ onAdd, onMore, moreActive, addOpen }) {
  const tab = ({ to, label, Icon, end }) => (
    <NavLink key={to} to={to} end={end} className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
      <Icon size={24} />
      <span>{label}</span>
    </NavLink>
  )
  return (
    <nav className="tabbar" aria-label="Main">
      {tab({ to: '/', label: 'Home', Icon: HomeIcon, end: true })}
      {tab({ to: '/expenses', label: 'Expenses', Icon: ListIcon })}
      <div className="tab-slot">
        <button type="button" className="tab-add" onClick={onAdd} aria-label="Add an expense" aria-haspopup="dialog" aria-expanded={addOpen}>
          <PlusIcon size={28} />
        </button>
      </div>
      {tab({ to: '/shopping', label: 'Shopping', Icon: CartIcon })}
      <button type="button" className={`tab ${moreActive ? 'active' : ''}`} onClick={onMore} aria-haspopup="dialog">
        <MenuIcon size={24} />
        <span>More</span>
      </button>
    </nav>
  )
}
