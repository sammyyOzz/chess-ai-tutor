import { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type Tone = 'neutral' | 'good' | 'warning' | 'critical' | 'accent'

const TONES: Record<Tone, string> = {
  neutral: 'border-border bg-secondary text-muted-foreground',
  good: 'border-[#0ca30c]/30 bg-[#0ca30c]/10 text-[#3fcf3f]',
  warning: 'border-[#fab219]/30 bg-[#fab219]/10 text-[#fab219]',
  critical: 'border-[#d03b3b]/30 bg-[#d03b3b]/10 text-[#f0706f]',
  accent: 'border-primary/30 bg-primary/10 text-primary',
}

/** State, never a series. Always a word — the colour is a reinforcement, so a
 *  reader who cannot see it loses nothing. */
export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode
  tone?: Tone
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap',
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  )
}

export function PlanBadge({ plan, lapsed }: { plan: string; lapsed?: boolean }) {
  if (lapsed) return <Badge tone="warning">Lapsed pro</Badge>
  return plan === 'pro' ? <Badge tone="accent">Pro</Badge> : <Badge>Free</Badge>
}

export function StatusBadge({ status }: { status: string }) {
  const tone: Tone =
    status === 'active' ? 'good' : status === 'completed' ? 'accent' : status === 'abandoned' ? 'warning' : 'neutral'
  return <Badge tone={tone}>{status.charAt(0).toUpperCase() + status.slice(1)}</Badge>
}
