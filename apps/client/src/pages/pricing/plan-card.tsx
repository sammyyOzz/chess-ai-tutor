import { Check, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatPrice } from '@/api/billing'
import type { Plan } from '@/types'

interface PlanCardProps {
  plan: Plan
  /** Draws the card as the recommended one, and fills its button. */
  featured?: boolean
  /** Shown above the price — "Save $2" on the quarterly card. */
  badge?: string
  /** What the button says. */
  action: string
  onAction?: () => void
  disabled?: boolean
  busy?: boolean
  /** Replaces the button when this is the plan the account is already on. */
  current?: boolean
}

function PlanCard({
  plan,
  featured = false,
  badge,
  action,
  onAction,
  disabled = false,
  busy = false,
  current = false,
}: PlanCardProps) {
  const isFree = plan.amount === 0

  return (
    <div
      className={`relative flex flex-col rounded-2xl border p-7 transition-colors ${
        featured
          ? 'border-primary/50 bg-linear-to-b from-[#171c3f] to-[#0e111d] shadow-[0_0_40px_-12px] shadow-primary/30'
          : 'border-border bg-card hover:border-primary/30'
      }`}
    >
      {featured && (
        <span className="absolute -top-3 left-7 flex items-center gap-1.5 rounded-full bg-linear-to-r from-primary to-accent-violet px-3 py-1 text-[11px] font-semibold tracking-wide text-white uppercase">
          <Sparkles className="size-3" />
          Most popular
        </span>
      )}

      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-semibold text-foreground">{plan.name}</h3>
        {badge && (
          <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-400">
            {badge}
          </span>
        )}
      </div>

      <p className="mt-2 min-h-10 text-sm text-muted-foreground">{plan.tagline}</p>

      <div className="mt-6 flex items-baseline gap-1.5">
        <span className="text-4xl font-bold tracking-tight text-foreground">
          {isFree ? 'Free' : formatPrice(plan.amount, plan.currency)}
        </span>
        {plan.interval && (
          <span className="text-sm text-muted-foreground">
            {plan.interval === 'monthly' ? '/ month' : '/ quarter'}
          </span>
        )}
      </div>

      {plan.interval === 'quarterly' && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          {formatPrice(Math.round(plan.amount / 3), plan.currency)} a month, billed every three
        </p>
      )}
      {plan.interval === 'monthly' && (
        <p className="mt-1.5 text-xs text-muted-foreground">Cancel any time</p>
      )}
      {isFree && <p className="mt-1.5 text-xs text-muted-foreground">No card needed</p>}

      <ul className="mt-7 flex flex-1 flex-col gap-3">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5 text-sm text-muted-foreground">
            <Check
              className={`mt-0.5 size-4 shrink-0 ${featured ? 'text-accent-violet' : 'text-primary'}`}
              strokeWidth={2.5}
            />
            {feature}
          </li>
        ))}
      </ul>

      <div className="mt-8">
        {current ? (
          <div className="flex h-11 items-center justify-center rounded-xl border border-border bg-secondary/60 text-sm font-medium text-muted-foreground">
            Your current plan
          </div>
        ) : (
          <Button
            size="lg"
            variant={featured ? 'default' : 'outline'}
            disabled={disabled || busy}
            onClick={onAction}
            className={
              featured
                ? 'h-11 w-full rounded-xl bg-linear-to-r from-primary to-accent-violet text-sm font-semibold text-white hover:opacity-90'
                : 'h-11 w-full rounded-xl border-[#474b59] bg-transparent text-sm font-semibold dark:bg-transparent'
            }
          >
            {busy ? 'Starting checkout…' : action}
          </Button>
        )}
      </div>
    </div>
  )
}

export default PlanCard
