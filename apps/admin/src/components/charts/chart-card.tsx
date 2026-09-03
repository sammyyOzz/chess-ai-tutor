import { ReactNode, useId, useState } from 'react'
import { Table2, LineChart as LineChartIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface TableColumn {
  key: string
  label: string
  /** Right-aligned and tabular — use for every numeric column. */
  numeric?: boolean
}

interface ChartCardProps {
  title: string
  subtitle?: string
  /** The chart itself. */
  children: ReactNode
  /** The accessibility twin. Every chart has one: colour and position are not
   *  the only way to reach a value, and a screen reader gets real markup
   *  rather than an SVG full of paths. */
  columns: TableColumn[]
  rows: Record<string, ReactNode>[]
  /** Legend entries, drawn above the plot. Present whenever there are two or
   *  more series — identity is never left to colour-matching alone. */
  legend?: { label: string; color: string; shape?: 'line' | 'rect' }[]
  className?: string
  /** Held at reduced opacity during a refetch instead of collapsing to a
   *  skeleton, so the frame never jumps. */
  stale?: boolean
}

export function ChartCard({
  title,
  subtitle,
  children,
  columns,
  rows,
  legend,
  className,
  stale = false,
}: ChartCardProps) {
  const [showTable, setShowTable] = useState(false)
  const titleId = useId()

  return (
    <figure
      className={cn(
        'flex min-w-0 flex-col rounded-xl border border-border bg-card p-4',
        className
      )}
      aria-labelledby={titleId}
    >
      <figcaption className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={titleId} className="text-sm font-semibold text-foreground">
            {title}
          </h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={() => setShowTable((shown) => !shown)}
          aria-pressed={showTable}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {showTable ? <LineChartIcon className="size-3.5" /> : <Table2 className="size-3.5" />}
          {showTable ? 'Chart' : 'Table'}
        </button>
      </figcaption>

      {legend && legend.length > 1 && !showTable && (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5">
          {legend.map((entry) => (
            <li key={entry.label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {/* Legends mirror the mark: a line key for lines, a swatch for
                  fills — so the key looks like the thing it names. */}
              <span
                aria-hidden
                className={cn('shrink-0 rounded-full', entry.shape === 'rect' ? 'size-2.5 rounded-[3px]' : 'h-0.5 w-4')}
                style={{ backgroundColor: entry.color }}
              />
              {entry.label}
            </li>
          ))}
        </ul>
      )}

      <div className={cn('min-w-0 flex-1 transition-opacity', stale && 'opacity-50')}>
        {showTable ? (
          <div className="max-h-72 overflow-auto rounded-lg border border-border">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-secondary">
                <tr>
                  {columns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={cn(
                        'px-3 py-2 font-medium text-muted-foreground',
                        column.numeric ? 'num text-right' : 'text-left'
                      )}
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={index} className="border-t border-border">
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn('px-3 py-1.5', column.numeric ? 'num text-right' : 'text-left')}
                      >
                        {row[column.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          children
        )}
      </div>
    </figure>
  )
}

/** Shown in place of a plot when there is genuinely nothing to draw. An empty
 *  chart with axes reads as "zero everywhere", which is a different claim. */
export function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="flex h-full min-h-[180px] items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
      {message}
    </div>
  )
}
