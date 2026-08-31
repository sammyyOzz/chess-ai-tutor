import { Link } from 'react-router-dom'
import { Sparkles, X } from 'lucide-react'
import { useChess } from '@/context/chess-context'
import { useSubscription } from '@/context/subscription-context'
import { isLow } from '@/lib/allowance'

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`
}

/** "45 tutor messages · 3 voice turns left this month."
 *
 *  Voice is the tighter of the two on the free plan — 5 against 50 — and a
 *  voice turn spends one of each, so a player watching only the message count
 *  would hit the voice limit with no warning at all. */
function summary(tutorRemaining: number, voiceRemaining: number | null): string {
  const parts = [count(tutorRemaining, 'tutor message')]
  if (voiceRemaining !== null) parts.push(count(voiceRemaining, 'voice turn'))
  return `${parts.join(' · ')} left this month.`
}

/** Sits above the chat input.
 *
 *  Two jobs: keep a free player's remaining allowances in view, and replace
 *  that with an upgrade prompt the moment a request is refused. A paywall the
 *  player only meets when it bites reads as a bug. */
function PlanStatus() {
  const { planLimit, dismissPlanLimit } = useChess()
  const { subscription } = useSubscription()

  if (planLimit) {
    return (
      <div className="plan-status limit">
        <Sparkles className="plan-status-icon" size={16} />
        <div className="plan-status-body">
          <p>{planLimit.message}</p>
          <Link to="/pricing" className="plan-status-cta">
            See Pro
          </Link>
        </div>
        <button onClick={dismissPlanLimit} aria-label="Dismiss" className="plan-status-close">
          <X size={14} />
        </button>
      </div>
    )
  }

  const usage = subscription?.usage
  // null remaining means unlimited; pro and admin accounts get nothing here.
  if (!usage || usage.tutor_messages.remaining === null) return null

  const low = isLow(usage.tutor_messages) || isLow(usage.voice_turns)

  return (
    <div className={low ? 'plan-status low' : 'plan-status'}>
      <span>{summary(usage.tutor_messages.remaining, usage.voice_turns.remaining)}</span>
      <Link to="/pricing" className="plan-status-cta">
        Upgrade
      </Link>
    </div>
  )
}

export default PlanStatus
