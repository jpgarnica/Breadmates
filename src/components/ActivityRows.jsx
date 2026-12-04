import Avatar from './Avatar.jsx'
import { CategoryIcon } from './ui.jsx'
import { CheckIcon } from './icons.jsx'
import { billRowMonthLabel, expenseIsSettled, settleView } from '../lib/activity.js'
import { myPositionOnExpense } from '../lib/expenseView.js'

export const money = (cents) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// A fully paid bill: its own green card so it never reads as a purchase. No payer, no "you owe".
export function BillRow({ row, onOpen }) {
  return (
    <button type="button" className="v-bill-paid-card" onClick={() => onOpen?.(row)}>
      <span className="check" aria-hidden="true">
        <CheckIcon size={20} strokeWidth={3} />
      </span>
      <span className="grow main">
        <span className="nm">{row.name}</span>
        <span className="sub">Paid by everyone</span>
      </span>
      <span className="end">
        <span className="amt">{money(row.cents)}</span>
        <span className="note">{billRowMonthLabel(row.bill)}</span>
      </span>
    </button>
  )
}

// An expense: what it means for me (owe, owed, settled, or not in it).
export function ExpenseRow({ row, shares, disputes = [], userId, nameOf, onOpen, now, balances = {}, showShare = false }) {
  const e = row.expense
  const pos = myPositionOnExpense(e, shares, userId)
  const inIt = e.paid_by === userId || shares.some((s) => s.expense_id === e.id && s.user_id === userId)
  const settled = expenseIsSettled({ expense: e, shares, meId: userId, balances, now })
  const myShare = shares.filter((s) => s.expense_id === e.id && s.user_id === userId).reduce((sum, s) => sum + s.share_cents, 0)
  const disputed = disputes.some((d) => d.expense_id === e.id && d.status === 'open')
  // Order matters: not part of it, then settled, then what I owe or am owed.
  const note = !inIt ? { text: 'Not in it', cls: 'out' } : settled ? { text: 'Settled', cls: 'settled' } : pos.kind === 'owe' ? { text: `you owe ${money(pos.cents)}`, cls: 'owe' } : pos.kind === 'owed' ? { text: `you're owed ${money(pos.cents)}`, cls: 'owed' } : { text: '', cls: '' }
  return (
    <button type="button" className={`v-exp ${!inIt || settled ? 'out' : ''}`} onClick={() => onOpen(e.id)}>
      <CategoryIcon category={e.category} size={40} />
      <span className="grow main">
        <span className="nm">
          {e.description}
          {disputed && <span className="mini-badge warn">Disputed</span>}
        </span>
        <span className="sub">
          {nameOf(e.paid_by)} paid{showShare && inIt ? ` · share ${money(myShare)}` : ''}
        </span>
      </span>
      <span className="end">
        <span className="amt">{money(e.amount_cents)}</span>
        <span className={`note ${note.cls}`}>{note.text}</span>
      </span>
    </button>
  )
}

// A recorded settle-up: a white greyed row. Title is the other person, then "You paid" or "Paid you", the amount and "Settled".
export function SettleRow({ row, userId, nameOf }) {
  const v = settleView(row.payment, userId, nameOf)
  return (
    <div className="v-exp out settle-row-card">
      <Avatar userId={v.who} size={40} />
      <span className="grow main">
        <span className="nm">{v.title}</span>
        <span className="sub">{v.sub}</span>
      </span>
      <span className="end">
        <span className="amt">{money(row.cents)}</span>
        <span className="note settled">Settled</span>
      </span>
    </div>
  )
}
