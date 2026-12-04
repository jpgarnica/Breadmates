import { useEffect, useState } from 'react'
import ConfirmSheet from '../components/ConfirmSheet.jsx'
import Scroll from '../components/Scroll.jsx'
import Avatar from '../components/Avatar.jsx'
import { CheckIcon, SparkleIcon, VoteIcon } from '../components/icons.jsx'
import { NoticeToast } from '../components/Toast.jsx'
import { EmptyState, Skeleton } from '../components/ui.jsx'
import { useAuth } from '../lib/auth.jsx'
import { suggestResolution } from '../lib/api.js'
import { castVote, closePoll, createPoll, deletePoll, fetchPolls, useAsync } from '../lib/data.js'
import { leader, majorityWinner, ruleSuggestion, tally, validatePoll } from '../lib/votes.js'

function VotesInner() {
  const { household, members, userId, nameOf } = useAuth()
  const { data, loading, error, reload } = useAsync(() => fetchPolls(household.id), [household.id])

  const [question, setQuestion] = useState('')
  const [optionTexts, setOptionTexts] = useState(['', ''])
  const [formError, setFormError] = useState('')
  const [creating, setCreating] = useState(false) // is the start-a-poll form showing
  const [notice, setNotice] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [pollError, setPollError] = useState({}) // pollId -> message
  const [suggestions, setSuggestions] = useState({}) // pollId -> { busy, source, text }

  // Live results: refresh every few seconds while the tab is visible.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) reload()
    }, 5000)
    return () => clearInterval(timer)
  }, [reload])

  if (error) return <div className="alert error">{error}</div>
  if (loading && !data) return <Skeleton rows={3} height={150} />

  const memberCount = members.length

  async function create(e) {
    e.preventDefault()
    setFormError('')
    setNotice('')
    const problem = validatePoll(question, optionTexts)
    if (problem) return setFormError(problem)
    try {
      await createPoll({
        householdId: household.id,
        userId,
        question: question.trim(),
        options: optionTexts.map((o) => o.trim()).filter(Boolean),
      })
      setQuestion('')
      setOptionTexts(['', ''])
      setNotice('Poll created. Ask your roommates to vote.')
      setCreating(false)
      reload()
    } catch (err) {
      setFormError(err.message)
    }
  }

  async function vote(poll, optionIndex) {
    setPollError((p) => ({ ...p, [poll.id]: '' }))
    setNotice('')
    try {
      await castVote({ pollId: poll.id, userId, optionIndex })
      // Re-read votes so the majority check uses everyone's latest votes.
      const fresh = await fetchPolls(household.id)
      const freshVotes = fresh.votes.filter((v) => v.poll_id === poll.id)
      const winner = majorityWinner(tally(poll.options.length, freshVotes), memberCount)
      if (winner !== null) {
        await closePoll(poll.id)
        setNotice(`A majority chose "${poll.options[winner]}". The poll is now closed.`)
      }
      reload()
    } catch (err) {
      setPollError((p) => ({ ...p, [poll.id]: err.message }))
      reload()
    }
  }

  async function close(poll) {
    setPollError((p) => ({ ...p, [poll.id]: '' }))
    try {
      await closePoll(poll.id)
      reload()
    } catch (err) {
      setPollError((p) => ({ ...p, [poll.id]: err.message }))
    }
  }

  async function removePoll(poll) {
    setDeleting(null)
    try {
      await deletePoll(poll.id)
      setNotice('Poll deleted.')
      reload()
    } catch (err) {
      setPollError((p) => ({ ...p, [poll.id]: err.message }))
    }
  }

  async function ask(poll, counts) {
    setSuggestions((s) => ({ ...s, [poll.id]: { busy: true } }))
    const fallback = ruleSuggestion({ options: poll.options, counts, memberCount })
    const result = await suggestResolution(poll.id, fallback)
    setSuggestions((s) => ({ ...s, [poll.id]: { busy: false, source: result.source, text: result.suggestion } }))
  }

  const open = data.polls.filter((p) => p.status === 'open')
  const closed = data.polls.filter((p) => p.status === 'closed')

  function renderPoll(poll) {
    const votes = data.votes.filter((v) => v.poll_id === poll.id)
    const counts = tally(poll.options.length, votes)
    const mine = votes.find((v) => v.user_id === userId)?.option_index ?? null
    const isOpen = poll.status === 'open'
    const winner = majorityWinner(counts, memberCount)
    const lead = leader(counts)
    const suggestion = suggestions[poll.id]

    return (
      <div key={poll.id} className="v-poll">
        <div className="q-row">
          <h2 className="q">{poll.question}</h2>
          <span className={`v-status ${isOpen ? 'open' : 'closed'}`}>{isOpen ? 'Open' : 'Closed'}</span>
        </div>
        <div className="by">
          {poll.created_by && <Avatar userId={poll.created_by} size={20} />}
          <span>
            Started by {poll.created_by ? nameOf(poll.created_by) : 'someone'} · {votes.length} of {memberCount} have voted
          </span>
        </div>

        <div className="opts">
          {poll.options.map((option, i) => {
            const voters = votes.filter((v) => v.option_index === i).map((v) => v.user_id)
            return (
              <button key={i} type="button" className={`v-opt-row ${mine === i ? 'mine' : ''}`} disabled={!isOpen} aria-pressed={mine === i} onClick={() => vote(poll, i)}>
                {mine === i && <CheckIcon size={16} strokeWidth={3} />}
                <span className="on">{option}</span>
                {voters.length > 0 && (
                  <span className="vf" aria-label={`Voted: ${voters.map((id) => nameOf(id)).join(', ')}`}>
                    {voters.slice(0, 3).map((id, k) => (
                      <Avatar key={id} userId={id} size={20} ring style={{ marginLeft: k ? -6 : 0 }} />
                    ))}
                    {voters.length > 3 && (
                      <span className="more" style={{ marginLeft: -6 }}>
                        +{voters.length - 3}
                      </span>
                    )}
                  </span>
                )}
                <span className="grow" />
                <span className="cnt">
                  {counts[i]} {counts[i] === 1 ? 'vote' : 'votes'}
                </span>
              </button>
            )
          })}
        </div>

        {!isOpen && (
          <div className="alert ok">
            {winner !== null
              ? `Decided: ${poll.options[winner]}`
              : lead !== null
                ? `Closed. "${poll.options[lead]}" had the most votes but not a majority.`
                : 'Closed without a clear winner.'}
          </div>
        )}
        {pollError[poll.id] && <div className="alert error">{pollError[poll.id]}</div>}

        {suggestion?.text && (
          <div className="suggestion-box">
            <div className="row wrap">
              <strong>Suggestion</strong>
              {suggestion.source === 'ai' ? (
                <span className="badge ai">
                  <SparkleIcon size={14} /> AI
                </span>
              ) : (
                <span className="badge">Basic: AI unavailable</span>
              )}
            </div>
            <div>{suggestion.text}</div>
            <div className="muted small-text">Only a suggestion. The vote decides.</div>
          </div>
        )}

        <div className="v-poll-actions">
          <button type="button" className="v-ask" disabled={suggestion?.busy} onClick={() => ask(poll, counts)}>
            <SparkleIcon size={14} />
            {suggestion?.busy ? 'Thinking…' : 'Ask AI for a suggestion'}
          </button>
          {isOpen && poll.created_by === userId && (
            <button type="button" className="link-quiet" onClick={() => close(poll)}>
              Close poll
            </button>
          )}
          {poll.created_by === userId && (
            <button type="button" className="link-quiet" onClick={() => setDeleting(poll)}>
              Delete poll
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="v-polls">
      <NoticeToast text={notice} />
      <ConfirmSheet target={deleting} title="Delete this poll?" body={deleting ? `"${deleting.question}" and its votes will be removed.` : ''} onConfirm={removePoll} onCancel={() => setDeleting(null)} />
      <div className="v-head">
        <h1 className="v-title">Polls</h1>
        <button type="button" className="v-start" onClick={() => setCreating((c) => !c)}>
          {creating ? 'Cancel' : 'Start a poll'}
        </button>
      </div>
      <p className="v-intro">A poll closes when more than half the household picks the same option.</p>

      {creating && (
        <form className="v-poll form" onSubmit={create}>
          <h2>Start a poll</h2>
          <label>
            What needs deciding?
            <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={140} placeholder="The washer is broken. Fix it or call maintenance?" />
          </label>
          {optionTexts.map((text, i) => (
            <label key={i}>
              Option {i + 1}
              <input value={text} maxLength={60} onChange={(e) => setOptionTexts((cur) => cur.map((t, j) => (j === i ? e.target.value : t)))} />
            </label>
          ))}
          <button type="button" className="btn small" disabled={optionTexts.length >= 5} onClick={() => setOptionTexts((c) => [...c, ''])}>
            Add option
          </button>
          {formError && <div className="alert error">{formError}</div>}
          <button className="btn primary big" type="submit">
            Create poll
          </button>
        </form>
      )}

      {open.length === 0 && closed.length === 0 && (
        <div className="v-soft pad">
          <EmptyState icon={VoteIcon} title="No polls yet" hint="Start one to settle a household problem." />
        </div>
      )}
      {open.map(renderPoll)}
      {closed.length > 0 && <div className="v-label">Closed polls</div>}
      {closed.map(renderPoll)}
    </div>
  )
}

export default function Votes() {
  return (
    <Scroll>
      <VotesInner />
    </Scroll>
  )
}
