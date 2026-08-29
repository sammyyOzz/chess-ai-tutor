import { Link } from 'react-router-dom'
import { Sparkles, X } from 'lucide-react'
import { useChess } from '@/context/chess-context'
import { useSubscription } from '@/context/subscription-context'

/** Sits above the chat input.
 *
 *  Two jobs: warn a free player as their monthly allowance runs low, and
 *  replace that with an upgrade prompt the moment a request is refused. A
 *  paywall the player only meets when it bites reads as a bug. */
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

  const remaining = subscription?.usage?.tutor_messages.remaining
  // null means unlimited; pro and admin accounts get nothing here.
  if (remaining === null || remaining === undefined) return null
  // Only worth saying near the end of the month's allowance.
  if (remaining > 10) return null

  return (
    <div className="plan-status">
      <span>
        {remaining === 0
          ? "You've used this month's tutor messages."
          : `${remaining} tutor message${remaining === 1 ? '' : 's'} left this month.`}
      </span>
      <Link to="/pricing" className="plan-status-cta">
        Upgrade
      </Link>
    </div>
  )
}

export default PlanStatus
