import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AddBill from '../components/AddBill.jsx'
import AddExpenseSheets from '../components/AddExpenseSheets.jsx'
import { ArrowRightIcon, BoltIcon, CameraIcon, CloseIcon, DollarCircleIcon, SparkleIcon } from '../components/icons.jsx'
import Scroll from '../components/Scroll.jsx'
import Sheet from '../components/Sheet.jsx'
import { useToast } from '../components/Toast.jsx'
import { useAuth } from '../lib/auth.jsx'
import { smartAddEnabled } from '../lib/prefs.js'

// The + page: type it like a text, or pick scan receipt, quick expense, or bill. No tab bar here.
export default function Add() {
  const navigate = useNavigate()
  const toast = useToast()
  const { household } = useAuth()
  const [text, setText] = useState('')
  const [sheet, setSheet] = useState(null) // 'type' | 'manual' | 'bill'
  const [source, setSource] = useState(smartAddEnabled() ? 'ai' : 'basic')

  const close = () => setSheet(null)
  function submit(e) {
    e.preventDefault()
    if (!text.trim()) return toast.show('Type what you paid for first, like "Pizza night $64, split with Maaz and Rania".', 'error')
    setSheet('type')
  }

  return (
    <Scroll className="no-bar">
      <div className="v-head">
        <h1 className="v-title">Add</h1>
        <button type="button" className="v-circle" aria-label="Close" onClick={() => navigate(-1)}>
          <CloseIcon size={20} />
        </button>
      </div>

      <form className="v-type" onSubmit={submit}>
        <div className="top">
          <span className="lbl">
            <SparkleIcon size={14} strokeWidth={2.2} /> Type it like a text
          </span>
          <span className={`v-ai-chip ${source === 'ai' ? '' : 'basic'}`}>{source === 'ai' ? 'AI' : 'Basic parser'}</span>
        </div>
        <div className="entry">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={500} placeholder="Pizza night $64, split with Maaz and Rania" aria-label="Describe the expense" />
          <button type="submit" className="go" aria-label="Read it">
            <ArrowRightIcon size={22} strokeWidth={2.6} />
          </button>
        </div>
        <div className="hint">You see a preview and confirm before anything saves.</div>
      </form>

      <div className="v-label top-gap">OR CHOOSE</div>
      <div className="v-tiles-wrap">
        <button type="button" className="v-add-tile dark wide" onClick={() => navigate('/receipts', { replace: true })}>
          <span className="ic">
            <CameraIcon size={22} strokeWidth={2.2} />
          </span>
          <span className="tx">
            <b>Scan receipt</b>
            <small>Drag items to people</small>
          </span>
        </button>
        <button type="button" className="v-add-tile" onClick={() => setSheet('manual')}>
          <span className="ic">
            <DollarCircleIcon size={22} strokeWidth={2.2} />
          </span>
          <span className="tx">
            <b>Quick expense</b>
            <small>Split evenly</small>
          </span>
        </button>
        <button type="button" className="v-add-tile" onClick={() => setSheet('bill')}>
          <span className="ic">
            <BoltIcon size={22} strokeWidth={2.2} />
          </span>
          <span className="tx">
            <b>Bill</b>
            <small>Rent, power, internet</small>
          </span>
        </button>
      </div>

      <AddExpenseSheets
        mode={sheet === 'type' || sheet === 'manual' ? sheet : null}
        initialText={sheet === 'type' ? text : ''}
        onResult={(s) => setSource(s)}
        onClose={(saved) => {
          close()
          if (saved === true) navigate('/expenses')
        }}
      />
      <Sheet open={sheet === 'bill'} onClose={close} label="Add a bill" tall>
        {sheet === 'bill' && (
          <AddBill
            householdId={household.id}
            toast={toast}
            onDone={() => {
              close()
              navigate('/expenses?seg=bills')
            }}
          />
        )}
      </Sheet>
    </Scroll>
  )
}
