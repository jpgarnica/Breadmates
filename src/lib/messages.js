// Pure helpers for direct messages between roommates.
export const MAX_MESSAGE = 500

// Returns { ok, body, error }. Empty or whitespace-only messages cannot be sent.
export function validateMessage(text) {
  const body = String(text ?? '').trim()
  if (!body) return { ok: false, error: 'Type a message first.' }
  if (body.length > MAX_MESSAGE) return { ok: false, error: `Keep it under ${MAX_MESSAGE} characters.` }
  return { ok: true, body }
}

// Only my own conversations: messages I sent or received (the database enforces this too).
export const mine = (messages, meId) => messages.filter((m) => m.sender_id === meId || m.recipient_id === meId)

// The messages between me and one other person, oldest first.
export function thread(messages, meId, otherId) {
  return mine(messages, meId)
    .filter((m) => (m.sender_id === meId && m.recipient_id === otherId) || (m.sender_id === otherId && m.recipient_id === meId))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
}

export const isUnreadForMe = (m, meId) => m.recipient_id === meId && !m.read_at

// One row per other roommate: last message, unread flag. Threads with messages first (newest first), then the rest in the given order.
export function threadList(messages, meId, otherIds) {
  const rows = otherIds.map((id) => {
    const t = thread(messages, meId, id)
    const last = t[t.length - 1] ?? null
    return { otherId: id, last, unread: t.some((m) => isUnreadForMe(m, meId)) }
  })
  return rows.sort((a, b) => (a.last && b.last ? b.last.created_at.localeCompare(a.last.created_at) : a.last ? -1 : b.last ? 1 : 0))
}

export const hasUnread = (messages, meId) => mine(messages, meId).some((m) => isUnreadForMe(m, meId))
