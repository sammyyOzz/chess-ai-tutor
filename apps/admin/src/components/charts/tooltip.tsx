import { CHROME } from '@/lib/palette'

interface TooltipRow {
  label: string
  value: string
  color: string
}

/** One readout, every series at that x — the pointer never has to land on a
 *  line to get a value. The value leads and the series name follows: here the
 *  reader already has the series and wants the number. */
export function ChartTooltip({ title, rows }: { title: string; rows: TooltipRow[] }) {
  return (
    <div
      className="pointer-events-none rounded-lg border border-border bg-popover px-3 py-2 shadow-lg"
      style={{ backgroundColor: CHROME.surface }}
    >
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">{title}</p>
      <ul className="space-y-1">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-2 text-xs">
            {/* A short stroke, not a filled box: at tooltip density a swatch is
                data-weight ink doing a label's job. */}
            <span aria-hidden className="h-0.5 w-3 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
            <span className="tabular font-semibold text-foreground">{row.value}</span>
            <span className="text-muted-foreground">{row.label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Shared axis styling. Recessive by design — hairline, solid, one step off
 *  the surface. Dashed gridlines read as "threshold" when they are just a grid. */
export const axisProps = {
  stroke: CHROME.axis,
  tick: { fill: CHROME.muted, fontSize: 11 },
  tickLine: false,
} as const

export const gridProps = {
  stroke: CHROME.grid,
  strokeWidth: 1,
  vertical: false,
} as const
