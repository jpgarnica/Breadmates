import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import Avatar from '../components/Avatar.jsx'
import { ChevronLeftIcon, SendIcon } from '../components/icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useAuth } from '../lib/auth.jsx'
import { fetchMessages, markThreadRead, sendMessage, useAsync } from '../lib/data.js'
import { groupLabel } from '../lib/dates.js'
import { MAX_MESSAGE, thread, validateMessage } from '../lib/messages.js'

// One conversation. Mine are on the right in green, theirs on the left. Opening it marks their messages to me as read.
export default function Thread() {
  const { otherId } = useParams()
  const { userId, members, nameOf } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, reload } = useAsync(() => fetchMessages(userId), [userId])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const endRef = useRef(null)
  const valid = members.some((m) => m.user_id === otherId && m.user_id !== userId)
  const list = valid && data ? thread(data, userId, otherId) : []

  useEffect(() => {
    const t = setInterval(() => !document.hidden && reload(), 10000)
    return () => clearInterval(t)
  }, [reload])
  // Anything they sent me that I have not read is read now.
  useEffect(() => {
    if (valid && data) markThreadRead({ userId, otherId, messages: data }).then(() => {}, () => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.length, valid, otherId])
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [list.length])

  if (!valid) return <Navigate to="/messages" replace />

  async function send(e) {
    e.preventDefault()
    const v = validateMessage(text)
    if (!v.ok) return toast.show(v.error, 'error')
    setSending(true)
    try {
      await sendMessage({ senderId: userId, recipientId: otherId, body: v.body })
      setText('')
      await reload()
    } catch (err) {
      toast.show(err.message, 'error')
    } finally {
      setSending(false)
    }
  }

  let lastDay = ''
  return (
    <div className="v-thread">
      <div className="v-head back thread-head">
        <button type="button" className="v-circle" aria-label="Back to messages" onClick={() => navigate('/messages', { replace: true })}>
          <ChevronLeftIcon size={20} strokeWidth={2.4} />
        </button>
        <Avatar userId={otherId} size={36} />
        <h1 className="v-title sm">{nameOf(otherId)}</h1>
      </div>
      <div className="bubbles" aria-live="polite">
        {list.length === 0 && <div className="muted center-text">No messages yet. Say hi to {nameOf(otherId)}.</div>}
        {list.map((m) => {
          const day = groupLabel(m.created_at)
          const showDay = day !== lastDay
          lastDay = day
          return (
            <div key={m.id}>
              {showDay && <div className="daymark">{day}</div>}
              <div className={`bubble ${m.sender_id === userId ? 'mine' : 'theirs'}`}>{m.body}</div>
            </div>
          )
        })}
        <div ref={endRef} />
      </div>
      <form className="composer" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_MESSAGE} placeholder={`Message ${nameOf(otherId)}`} aria-label="Message" enterKeyHint="send" />
        <button type="submit" className="send" aria-label="Send" disabled={sending}>
          <SendIcon size={20} strokeWidth={2.2} />
        </button>
      </form>
    </div>
  )
}
