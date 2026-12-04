import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { BellIcon, BoltIcon, CheckIcon, ChevronIcon, CloseIcon, HomeIcon, WifiIcon } from './icons.jsx'
import { useAuth } from '../lib/auth.jsx'
import { alertsFor } from '../lib/alerts.js'
import { billCategory } from '../lib/activity.js'
import { todayISO } from '../lib/bills.js'
import { useHousehold } from '../lib/household.jsx'
import { remindersEnabled } from '../lib/prefs.js'

const ICONS = { utilities: BoltIcon, rent: HomeIcon, internet: WifiIcon }

// The bell on Home and More. A red "!" shows only while a bill is overdue and unpaid by me. Alerts come live from the bills.
export default function BellButton() {
  const { members, userId } = useAuth()
  const navigate = useNavigate()
  const { data } = useHousehold()
  const bills = data?.bills
  const [open, setOpen] = useState(false)
  const memberIds = members.map((m) => m.user_id)
  const { alerts, hasOverdue: overdueNow } = alertsFor({ bills: bills ?? [], userId, memberIds, today: todayISO() })
  const hasOverdue = overdueNow && remindersEnabled() // the Reminders switch on More controls the red badge

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const go = () => {
    setOpen(false)
    navigate('/expenses?seg=bills')
  }
  const host = typeof document !== 'undefined' ? document.querySelector('.app-layout') : null

  const sheet = open && (
    <div className="v-scrim" onClick={() => setOpen(false)}>
      <div className="v-alerts" role="dialog" aria-modal="true" aria-label="Alerts" onClick={(e) => e.stopPropagation()}>
        <div className="handle" aria-hidden="true" />
        <div className="head">
          <h2>Alerts</h2>
          <button type="button" className="x" aria-label="Close alerts" onClick={() => setOpen(false)}>
            <CloseIcon size={18} />
          </button>
        </div>
        {alerts.length === 0 ? (
          <div className="empty">
            <span className="ok">
              <CheckIcon size={26} />
            </span>
            <div className="t">You’re all caught up</div>
            <div className="s">No bills need your attention.</div>
          </div>
        ) : (
          <div className="list">
            {alerts.map((a) => {
              const Icon = ICONS[billCategory(a.name)] ?? BoltIcon
              return (
                <button key={a.id} type="button" className={`alert-card ${a.kind}`} onClick={go}>
                  <span className="ic">
                    <Icon size={20} />
                  </span>
                  <span className="tx">
                    <span className="title">{a.title}</span>
                    <span className="sub">{a.sub}</span>
                  </span>
                  <ChevronIcon size={16} />
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )

  return (
    <>
      <button type="button" className="v-circle v-bell" aria-label={hasOverdue ? 'Alerts, a bill is overdue' : 'Alerts'} onClick={() => setOpen(true)}>
        <BellIcon size={20} />
        {hasOverdue && (
          <span className="badge-bang" aria-hidden="true">
            !
          </span>
        )}
      </button>
      {sheet && host ? createPortal(sheet, host) : sheet}
    </>
  )
}
