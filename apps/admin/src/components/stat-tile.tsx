import { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { CHROME, SERIES, STATUS } from '@/lib/palette'
import { cn } from '@/lib/utils'

interface StatTileProps {
  label: string
  value: string
  /** Signed change against a named period, e.g. `{ change: 12, period: 'prior 7 days' }`. */
  delta?: { change: number; period: string }
  /** Whether a rise is good news. Failed payments rise badly; signups rise well. */
  upIsGood?: boolean
  /** 12-ish points of context. Drawn in the de-emphasis hue with the latest
   *  point accented — it shows shape, not values. */
  trend?: number[]
  hint?: ReactNode
  className?: string
}

export function StatTile({
  label,
  value,
  delta,
  upIsGood = true,
  trend,
  hint,
  className,
}: StatTileProps) {
  return (
    <div className={cn('flex flex-col rounded-xl border border-border bg-card p-4', className)}>
      <p className="text-xs text-muted-foreground">{label}</p>

      {/* Proportional figures, not tabular: equal-width digits make a number
          like 121 look loose at this size. */}
      <p className="mt-1 text-2xl font-semibold text-foreground">{value}</p>

      {delta && <Delta {...delta} upIsGood={upIsGood} />}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}

      {trend && trend.length > 1 && (
        <div className="mt-3">
          <Sparkline points={trend} />
        </div>
      )}
    </div>
  )
}

function Delta({ change, period, upIsGood }: { change: number; period: string; upIsGood: boolean }) {
  const flat = change === 0
  // Direction times whether up is good — a fall in failed payments is green.
  const good = change > 0 ? upIsGood : !upIsGood
  const Icon = flat ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight
  const color = flat ? CHROME.muted : good ? STATUS.good : STATUS.critical

  return (
    <p className="mt-1 flex items-center gap-1 text-xs" style={{ color }}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="tabular font-medium">
        {change > 0 ? '+' : ''}
        {change}%
      </span>
      <span className="text-muted-foreground">vs {period}</span>
    </p>
  )
}

/** A shape, not a plot: no axes, no labels, and never the only place a value
 *  can be read — the tile's own number is the value. */
export function Sparkline({ points, height = 28 }: { points: number[]; height?: number }) {
  const width = 96
  const max = Math.max(...points, 1)
  const min = Math.min(...points, 0)
  const span = max - min || 1

  const coords = points.map((point, index) => {
    const x = (index / (points.length - 1)) * width
    const y = height - ((point - min) / span) * height
    return [x, y] as const
  })

  const path = coords.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const [lastX, lastY] = coords[coords.length - 1]

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="overflow-visible">
      <path d={path} fill="none" stroke={CHROME.deemphasis} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {/* The current period in the accent, with the 2px surface ring. */}
      <circle cx={lastX} cy={lastY} r={3} fill={SERIES[0]} stroke={CHROME.surface} strokeWidth={2} />
    </svg>
  )
}

/** The one number the page leads with. Exactly one per view, in the same sans
 *  as everything else. */
export function HeroFigure({
  label,
  value,
  caption,
  delta,
  upIsGood = true,
}: {
  label: string
  value: string
  caption?: string
  delta?: { change: number; period: string }
  upIsGood?: boolean
}) {
  return (
    <div className="flex flex-col justify-center rounded-xl border border-border bg-card p-5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-5xl leading-none font-semibold text-foreground">{value}</p>
      {delta && <Delta {...delta} upIsGood={upIsGood} />}
      {caption && <p className="mt-2 text-xs text-muted-foreground">{caption}</p>}
    </div>
  )
}
