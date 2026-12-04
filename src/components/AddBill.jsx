import { useState } from 'react'
import { isValidISODate, todayISO } from '../lib/bills.js'
import { addBill } from '../lib/data.js'
import { parseDollarsToCents } from '../lib/money.js'

// The add-a-bill form. Shown in a sheet from the Add page.
export default function AddBill({ householdId, onDone, toast }) {
  const [name, setName] = useState('')
  const [amountText, setAmountText] = useState('')
  const [dueDate, setDueDate] = useState(todayISO())
  const [recurrence, setRecurrence] = useState('monthly')
  const [formError, setFormError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setFormError('')
    const cleanName = name.trim()
    const cents = parseDollarsToCents(amountText)
    if (!cleanName) return setFormError('Give the bill a name, like "Electric".')
    if (cents === null || cents <= 0) return setFormError('Enter the amount as a number above $0, like 135.50.')
    if (cents > 10000000) return setFormError('That amount is over $100,000. Check for a typo.')
    if (!isValidISODate(dueDate)) return setFormError('Pick a due date.')
    try {
      await addBill({ householdId, name: cleanName, amountCents: cents, dueDate, recurrence })
      toast.show(`Added ${cleanName}.`)
      onDone()
    } catch (err) {
      setFormError(err.message)
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <h2 className="sheet-title">Add a bill</h2>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Electric" />
      </label>
      <label>
        Amount (USD)
        <input value={amountText} onChange={(e) => setAmountText(e.target.value)} inputMode="decimal" placeholder="135.00" />
      </label>
      <div className="two-col">
        <label>
          Next due date
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <label>
          Repeats
          <select value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
            <option value="monthly">Monthly</option>
            <option value="weekly">Weekly</option>
            <option value="none">One time</option>
          </select>
        </label>
      </div>
      {formError && <div className="alert error">{formError}</div>}
      <button className="btn primary big" type="submit">
        Add bill
      </button>
    </form>
  )
}
