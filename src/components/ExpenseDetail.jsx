import { useAuth } from '../lib/auth.jsx'
import { friendlyDate } from '../lib/dates.js'
import { myPositionOnExpense, sharesByPerson } from '../lib/expenseView.js'
import { formatCents } from '../lib/money.js'
import Avatar from './Avatar.jsx'
import Sheet from './Sheet.jsx'
import { CategoryIcon } from './ui.jsx'

// Tap an expense to see it: title, total, who paid, date and each person's share. Nothing else.
export default function ExpenseDetail({ expense, shares, onClose, footer }) {
  const { userId, nameOf } = useAuth()
  const open = Boolean(expense)
  const e = expense
  const position = e ? myPositionOnExpense(e, shares, userId) : { kind: 'none', cents: 0 }
  const people = e ? sharesByPerson(e.id, shares) : []
  return (
    <Sheet open={open} onClose={onClose} label={e ? `Expense: ${e.description}` : 'Expense'}>
      {e && (
        <div className="stack detail">
          <div className="row">
            <CategoryIcon category={e.category} size={48} />
            <div className="row-main">
              <h2 className="detail-title">{e.description}</h2>
              <div className="row-sub">
                {nameOf(e.paid_by)} paid · {friendlyDate(e.created_at)}
              </div>
            </div>
          </div>
          <div className="detail-total">{formatCents(e.amount_cents)}</div>
          <div className="list">
            {people.map((p) => (
              <div key={p.userId} className="row-item" style={{ minHeight: 52 }}>
                <Avatar userId={p.userId} size={36} />
                <div className="row-main">
                  <div className="row-title" style={{ fontSize: 16 }}>
                    {p.userId === userId ? 'You' : nameOf(p.userId)}
                  </div>
                </div>
                <span className="money">{formatCents(p.cents)}</span>
              </div>
            ))}
          </div>
          {position.kind !== 'none' && (
            <div className={`muted small-text position ${position.kind}`}>
              {position.kind === 'owe' ? `You owe ${formatCents(position.cents)}` : `You're owed ${formatCents(position.cents)}`}
            </div>
          )}
          {footer}
        </div>
      )}
    </Sheet>
  )
}
