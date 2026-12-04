import Avatar from './Avatar.jsx'
import { CheckIcon } from './icons.jsx'

// The five roommates as profile pictures with first names under them. Selected = green ring and a check.
// `locked` is a person who is always selected and cannot be turned off (you, in the add step).
export default function PeoplePicker({ members, selected, onToggle, locked = null, label = 'People' }) {
  return (
    <div className="v-people-pick" role="group" aria-label={label}>
      {members.map((m) => {
        const on = selected.includes(m.user_id)
        const isLocked = m.user_id === locked
        return (
          <button
            key={m.user_id}
            type="button"
            className={`pp ${on ? 'on' : ''}`}
            aria-pressed={on}
            aria-label={`${m.display_name}${isLocked ? ' (you, always included)' : ''}`}
            disabled={isLocked}
            onClick={() => onToggle(m.user_id)}
          >
            <span className="face">
              <Avatar userId={m.user_id} size={44} faded={!on} />
              {on && (
                <span className="tick" aria-hidden="true">
                  <CheckIcon size={10} strokeWidth={4} />
                </span>
              )}
            </span>
            <span className="nm">{m.display_name}</span>
          </button>
        )
      })}
    </div>
  )
}
