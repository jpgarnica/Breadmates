import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChatIcon } from './icons.jsx'
import { useAuth } from '../lib/auth.jsx'
import { fetchMessages, useAsync } from '../lib/data.js'
import { hasUnread } from '../lib/messages.js'

// The chat bubble next to the bell on Home. A small green dot shows while I have unread messages. Checks every 10 seconds.
export default function ChatButton() {
  const { userId } = useAuth()
  const navigate = useNavigate()
  const { data, reload } = useAsync(() => fetchMessages(userId), [userId])
  useEffect(() => {
    const t = setInterval(() => !document.hidden && reload(), 10000)
    return () => clearInterval(t)
  }, [reload])
  const unread = hasUnread(data ?? [], userId)
  return (
    <button type="button" className="v-circle v-bell" aria-label={unread ? 'Messages, you have unread messages' : 'Messages'} onClick={() => navigate('/messages')}>
      <ChatIcon size={20} />
      {unread && <span className="chat-dot" aria-hidden="true" />}
    </button>
  )
}
