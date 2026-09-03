import { useState } from 'react'
import { ChartCard, ChartEmpty } from './chart-card'
import { CHROME, SERIES } from '@/lib/palette'
import { count, percent } from '@/lib/format'

export interface ShareDatum {
  label: string
  value: number
}

/**
 * Part-to-whole as one horizontal stacked bar.
 *
 * A stacked bar rather than a pie: at three or four slices a pie only reads at
 * a glance, and these numbers get compared. Segments are separated by a 2px
 * gap in the surface colour — never a stroke, which would add ink that is not
 * data.
 */
export function ShareBar({
  title,
  subtitle,
  data,
  unit,
  stale,
}: {
  title: string
  subtitle?: string
  data: ShareDatum[]
  unit: string
  stale?: boolean
}) {
  const [hovered, setHovered] = useState<string | null>(null)

  const shown = data.filter((datum) => datum.value > 0)
  const total = shown.reduce((sum, datum) => sum + datum.value, 0)

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      legend={shown.map((datum, index) => ({
        label: datum.label,
        color: SERIES[index % SERIES.length],
        shape: 'rect' as const,
      }))}
      columns={[
        { key: 'label', label: 'Category' },
        { key: 'value', label: unit, numeric: true },
        { key: 'share', label: 'Share', numeric: true },
      ]}
      rows={data.map((datum) => ({
        label: datum.label,
        value: count(datum.value),
        share: total ? percent((datum.value / total) * 100) : '—',
      }))}
      stale={stale}
    >
      {!total ? (
        <ChartEmpty message={`No ${unit.toLowerCase()} yet`} />
      ) : (
        <div>
          <div className="flex h-10 w-full overflow-hidden rounded-lg" role="img" aria-label={`${title}: ${shown.map((d) => `${d.label} ${d.value}`).join(', ')}`}>
            {shown.map((datum, index) => {
              const share = (datum.value / total) * 100
              const color = SERIES[index % SERIES.length]
              // A label only goes inside when it comfortably fits; below that
              // the value lives in the tooltip and the table, never clipped.
              const fits = share >= 12

              return (
                <div
                  key={datum.label}
                  className="relative flex items-center justify-center transition-opacity"
                  style={{
                    width: `${share}%`,
                    backgroundColor: color,
                    // The gap is the separator. Applied to every segment but
                    // the first so the bar still starts flush at the baseline.
                    marginLeft: index === 0 ? 0 : 2,
                    opacity: hovered && hovered !== datum.label ? 0.55 : 1,
                  }}
                  onMouseEnter={() => setHovered(datum.label)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(datum.label)}
                  onBlur={() => setHovered(null)}
                  tabIndex={0}
                  title={`${datum.label}: ${count(datum.value)} (${percent(share)})`}
                >
                  {fits && (
                    // Ink inside a fill is the one place text may leave the
                    // text tokens: picked against the fill so it always clears
                    // contrast.
                    <span className="tabular px-2 text-xs font-semibold text-white">
                      {count(datum.value)}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          <ul className="mt-3 space-y-1.5">
            {shown.map((datum, index) => (
              <li
                key={datum.label}
                className="flex items-center justify-between gap-3 text-xs"
                onMouseEnter={() => setHovered(datum.label)}
                onMouseLeave={() => setHovered(null)}
              >
                <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-[3px]"
                    style={{ backgroundColor: SERIES[index % SERIES.length] }}
                  />
                  <span className="truncate">{datum.label}</span>
                </span>
                <span className="tabular shrink-0 text-foreground">
                  {count(datum.value)}
                  <span className="ml-1.5 text-muted-foreground">
                    {percent((datum.value / total) * 100)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartCard>
  )
}

/**
 * A single ratio against its total.
 *
 * The form for "how much of the whole is this" when there are exactly two
 * parts — a two-slice pie says the same thing with more ink. The unfilled
 * track is a lighter step of the same ramp, so the state reads across the
 * whole bar rather than only where it is filled.
 */
export function Meter({
  label,
  value,
  total,
  caption,
}: {
  label: string
  value: number
  total: number
  caption?: string
}) {
  const share = total ? (value / total) * 100 : 0

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold text-foreground">{label}</h3>
        <span className="text-lg font-semibold text-foreground">{percent(share)}</span>
      </div>

      <div
        className="mt-3 h-2 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: CHROME.deemphasis }}
        role="meter"
        aria-valuenow={Math.round(share)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div className="h-full rounded-full" style={{ width: `${share}%`, backgroundColor: SERIES[0] }} />
      </div>

      <p className="mt-2 text-xs text-muted-foreground">
        {caption ?? `${count(value)} of ${count(total)}`}
      </p>
    </div>
  )
}
