import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import Avatar from '../components/Avatar.jsx'
import { ChevronLeftIcon } from '../components/icons.jsx'
import Scroll from '../components/Scroll.jsx'
import { Skeleton } from '../components/ui.jsx'
import { useAuth } from '../lib/auth.jsx'
import { fetchMessages, useAsync } from '../lib/data.js'
import { groupLabel } from '../lib/dates.js'
import { threadList } from '../lib/messages.js'

// The Messages list: the other four roommates, last message and an unread dot. "<" goes to Home.
export default function Messages() {
  const { userId, members, nameOf } = useAuth()
  const navigate = useNavigate()
  const { data, loading, error, reload } = useAsync(() => fetchMessages(userId), [userId])
  useEffect(() => {
    const t = setInterval(() => !document.hidden && reload(), 10000)
    return () => clearInterval(t)
  }, [reload])
  const others = members.filter((m) => m.user_id !== userId).map((m) => m.user_id)
  const rows = threadList(data ?? [], userId, others)

  return (
    <Scroll className="no-bar">
      <div className="v-head back">
        <button type="button" className="v-circle" aria-label="Back" onClick={() => navigate('/', { replace: true })}>
          <ChevronLeftIcon size={20} strokeWidth={2.4} />
        </button>
        <h1 className="v-title sm">Messages</h1>
      </div>
      {error && <div className="alert error">{error}</div>}
      {loading && !data && <Skeleton rows={4} height={64} />}
      {data && (
        <div className="v-soft rows">
          {rows.map(({ otherId, last, unread }) => (
            <button key={otherId} type="button" className={`v-thread-row ${unread ? 'unread' : ''}`} onClick={() => navigate(`/messages/${otherId}`)}>
              <Avatar userId={otherId} size={44} />
              <span className="grow main">
                <span className="nm">{nameOf(otherId)}</span>
                <span className="sub">{last ? `${last.sender_id === userId ? 'You: ' : ''}${last.body}` : 'No messages yet'}</span>
              </span>
              <span className="end">
                {last && <span className="when">{groupLabel(last.created_at)}</span>}
                {unread && <span className="dot" aria-label="Unread" />}
              </span>
            </button>
          ))}
        </div>
      )}
    </Scroll>
  )
}
