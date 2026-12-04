import { useEffect, useRef, useState } from 'react'
import Avatar from './Avatar.jsx'
import { CardIcon, CheckIcon } from './icons.jsx'
import Sheet from './Sheet.jsx'
import { useToast } from './Toast.jsx'
import { recordPayments } from '../lib/data.js'
import { formatCents } from '../lib/money.js'
import { allSelected, paymentsFor, payLabel, selectedTotal, toggleAll, toggleOne } from '../lib/settle.js'

const SCAN_MS = 1200
const HOLD_MS = 1000

// "Settle up": pick who to pay, confirm, done. `rows` = the people I owe (the same list Home shows).
export default function SettleSheet({ open, onClose, rows, householdId, meId, nameOf }) {
  const toast = useToast()
  const [selected, setSelected] = useState([])
  const [phase, setPhase] = useState('pick') // pick -> scan -> paid
  const [paying, setPaying] = useState(null) // { names, total, label } kept while the confirm sheet is up
  const timers = useRef([])

  useEffect(() => {
    if (open) {
      setSelected([])
      setPhase('pick')
    }
    return () => {
      timers.current.forEach(clearTimeout)
      timers.current = []
    }
  }, [open])

  const total = selectedTotal(selected, rows)
  const label = payLabel(selected, rows, nameOf, formatCents)
  const canPay = total > 0

  function pay() {
    if (!canPay || phase !== 'pick') return
    const payments = paymentsFor({ householdId, meId, selected, rows })
    setPaying({ total, label: label.replace(/ \$[\d,]+\.\d\d$/, '') })
    setPhase('scan')
    timers.current.push(
      setTimeout(async () => {
        try {
          await recordPayments(payments) // the screen updates the moment this starts (shared store)
          setPhase('paid')
          timers.current.push(setTimeout(onClose, HOLD_MS))
        } catch (err) {
          setPhase('pick')
          toast.show(err.message, 'error')
        }
      }, SCAN_MS)
    )
  }

  if (!open) return null

  if (phase !== 'pick' && paying) {
    return (
      <div className="sheet-overlay" role="presentation">
        <div className="sheet wallet" role="dialog" aria-modal="true" aria-label="Confirm payment" tabIndex={-1}>
          {phase === 'scan' ? (
            <>
              <span className="wallet-card"><CardIcon size={20} /></span>
              <div className="wallet-title">{paying.label} {formatCents(paying.total)}</div>
              <div className="faceid" aria-hidden="true">
                <i className="c tl" /><i className="c tr" /><i className="c bl" /><i className="c br" />
                <span className="face-dot l" /><span className="face-dot r" /><span className="face-smile" />
              </div>
              <div className="wallet-sub">Confirm with Face ID</div>
            </>
          ) : (
            <>
              <span className="paid-circle"><svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path className="tick" d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
              <div className="wallet-title big">Paid</div>
              <div className="wallet-sub">{formatCents(paying.total)}</div>
            </>
          )}
        </div>
      </div>
    )
  }

  const everyone = allSelected(selected, rows)
  return (
    <Sheet open={open} onClose={onClose} label="Settle up">
      <div className="stack settle">
        <h2 className="sheet-title">Settle up</h2>
        {rows.length === 0 ? (
          <>
            <div className="settle-empty">
              <span className="ok"><CheckIcon size={26} /></span>
              <div className="t">You’re all settled up</div>
            </div>
            <button type="button" className="v-pay" onClick={onClose}>Done</button>
          </>
        ) : (
          <>
            <div className="settle-list" role="group" aria-label="People you owe">
              <button type="button" className="settle-row all" role="checkbox" aria-checked={everyone} onClick={() => setSelected(toggleAll(selected, rows))}>
                <span className="grow nm">Select all</span>
                <span className={`tap ${everyone ? 'on' : ''}`}>{everyone && <CheckIcon size={14} strokeWidth={3.4} />}</span>
              </button>
              {rows.map((r) => {
                const on = selected.includes(r.userId)
                return (
                  <button key={r.userId} type="button" className="settle-row" role="checkbox" aria-checked={on} onClick={() => setSelected(toggleOne(selected, r.userId))}>
                    <Avatar userId={r.userId} size={38} />
                    <span className="grow nm">{nameOf(r.userId)}</span>
                    <span className="amt">{formatCents(r.cents)}</span>
                    <span className={`tap ${on ? 'on' : ''}`}>{on && <CheckIcon size={14} strokeWidth={3.4} />}</span>
                  </button>
                )
              })}
            </div>
            <div className="settle-total"><span>Total</span><b>{formatCents(total)}</b></div>
            <button type="button" className="v-pay" aria-disabled={!canPay} onClick={pay}>
              {label}
            </button>
          </>
        )}
      </div>
    </Sheet>
  )
}
