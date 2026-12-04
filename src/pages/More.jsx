import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BellButton from '../components/BellButton.jsx'
import Avatar from '../components/Avatar.jsx'
import { BellIcon, ChevronIcon, LogoutIcon, PencilIcon, PiggyIcon, SparkleIcon, VoteIcon, PeopleIcon } from '../components/icons.jsx'
import Scroll from '../components/Scroll.jsx'
import { useToast } from '../components/Toast.jsx'
import { useAuth } from '../lib/auth.jsx'
import { DEMO_MODE, DEMO_PASSWORD, demoEmail } from '../lib/demoUsers.js'
import { remindersEnabled, setReminders, setSmartAdd, smartAddEnabled } from '../lib/prefs.js'
import { shortHouse } from './Dashboard.jsx'

function Toggle({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`v-switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      <span />
    </button>
  )
}

export default function More() {
  const { me, userId, session, household, members, signIn, signOut } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [reminders, setRem] = useState(remindersEnabled())
  const [smart, setSmart] = useState(smartAddEnabled())
  const [switching, setSwitching] = useState(false)
  const [busy, setBusy] = useState('')
  const others = members.filter((m) => m.user_id !== userId)
  const canSwitch = DEMO_MODE && Boolean(DEMO_PASSWORD)

  async function switchTo(name) {
    if (name === me?.display_name) return setSwitching(false)
    setBusy(name)
    try {
      await signIn(demoEmail(name), DEMO_PASSWORD)
      setSwitching(false)
      navigate('/')
    } catch (err) {
      toast.show(err.message || 'Could not switch roommate.', 'error')
    } finally {
      setBusy('')
    }
  }
  async function out() {
    await signOut()
    navigate('/login')
  }

  return (
    <Scroll>
      <div className="v-head">
        <h1 className="v-title">More</h1>
        <BellButton />
      </div>

      <div className="v-profile">
        <Avatar userId={userId} size={56} ring style={{ boxShadow: '0 0 0 1px rgba(255,255,255,.4)' }} />
        <div className="tx">
          <div className="n">{me?.display_name}</div>
          <div className="e">{session?.user?.email}</div>
          <div className="a">{shortHouse(household)}</div>
        </div>
      </div>

      <div className="v-tiles2">
        <button type="button" className="v-tile2" onClick={() => navigate('/votes')}>
          <span className="chip"><VoteIcon size={22} /></span>
          <span className="tx">
            <span className="t">Polls</span>
            <span className="s">Vote on house stuff</span>
          </span>
        </button>
        <button type="button" className="v-tile2" onClick={() => navigate('/fund')}>
          <span className="chip"><PiggyIcon size={22} /></span>
          <span className="tx">
            <span className="t">Emergency fund</span>
            <span className="s">Shared safety net</span>
          </span>
        </button>
      </div>

      <div className="v-label lg">ROOMMATES</div>
      <div className="v-soft rows">
        {others.map((m) => (
          <div key={m.user_id} className="v-line">
            <Avatar userId={m.user_id} size={36} />
            <span className="grow nm">{m.display_name}</span>
            <span className="side">Roommate</span>
          </div>
        ))}
        <button type="button" className="v-line action" onClick={() => toast.show('Roommates are set up by your household admin.')}>
          <span className="ic">
            <PencilIcon size={18} />
          </span>
          <span className="grow nm">Edit roommates</span>
          <ChevronIcon size={14} strokeWidth={2.4} />
        </button>
      </div>

      <div className="v-label lg">SETTINGS</div>
      <div className="v-soft rows">
        <div className="v-line two">
          <span className="ic">
            <BellIcon size={18} />
          </span>
          <span className="grow">
            <span className="nm">Reminders</span>
            <span className="sub">Bills and who owes you</span>
          </span>
          <Toggle on={reminders} label="Reminders" onChange={(v) => { setRem(v); setReminders(v) }} />
        </div>
        <div className="v-line two">
          <span className="ic">
            <SparkleIcon size={18} />
          </span>
          <span className="grow">
            <span className="nm">Smart add</span>
            <span className="sub">Type it like a text. You confirm first.</span>
          </span>
          <Toggle on={smart} label="Smart add" onChange={(v) => { setSmart(v); setSmartAdd(v) }} />
        </div>
      </div>

      {canSwitch && (
      <div className="v-soft rows switch-card">
        <>
            <button type="button" className="v-line action" aria-expanded={switching} onClick={() => setSwitching((s) => !s)}>
              <span className="ic">
                <PeopleIcon size={18} />
              </span>
              <span className="grow nm">Switch roommate (demo)</span>
              <ChevronIcon size={14} strokeWidth={2.4} />
            </button>
            {switching && (
              <div className="v-switch-list">
                {members.map((m) => (
                  <button key={m.user_id} type="button" className={`v-pill ${m.user_id === userId ? 'on' : ''}`} disabled={Boolean(busy)} onClick={() => switchTo(m.display_name)}>
                    <Avatar name={m.display_name} size={24} />
                    {busy === m.display_name ? 'Switching…' : m.display_name}
                  </button>
                ))}
              </div>
            )}
          </>
      </div>
      )}

      <div className="v-soft rows signout-card">
        <button type="button" className="v-line action danger" onClick={out}>
          <span className="ic">
            <LogoutIcon size={18} />
          </span>
          <span className="grow nm">Sign out</span>
        </button>
      </div>
    </Scroll>
  )
}
