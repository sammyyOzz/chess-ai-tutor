import { Check, Minus } from 'lucide-react'
import type { Usage } from '@/types'

/** The split, stated plainly. What is metered is what costs real money to
 *  serve — the tutor's model calls, transcription, and engine time. Everything
 *  else is the same on both plans, which is the point of the table. */
const rows: { feature: string; free: string | boolean; pro: string | boolean }[] = [
  { feature: 'Games against Stockfish', free: 'Unlimited', pro: 'Unlimited' },
  { feature: 'All six engine strengths', free: true, pro: true },
  { feature: 'Move hints and click-to-move', free: true, pro: true },
  { feature: 'Take backs and redo', free: 'Unlimited', pro: 'Unlimited' },
  { feature: 'Move-list review', free: true, pro: true },
  { feature: 'Tutor messages', free: '50 a month', pro: 'Unlimited' },
  { feature: 'Hands-free voice play', free: '5 turns a month', pro: 'Unlimited' },
  { feature: 'Same tutor model on both plans', free: true, pro: true },
  { feature: 'Blunder detection on every move', free: true, pro: true },
  { feature: 'Engine analysis depth', free: 'Standard', pro: 'Deep' },
  { feature: 'Saved games', free: '10', pro: 'Unlimited' },
]

function Cell({ value, accent }: { value: string | boolean; accent: boolean }) {
  if (value === true) {
    return (
      <Check
        className={`mx-auto size-4 ${accent ? 'text-accent-violet' : 'text-primary'}`}
        strokeWidth={2.5}
        aria-label="Included"
      />
    )
  }
  if (value === false) {
    return <Minus className="mx-auto size-4 text-muted-foreground/50" aria-label="Not included" />
  }
  return (
    <span className={`text-sm ${accent ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>
      {value}
    </span>
  )
}

function ComparisonTable({ usage }: { usage?: Usage }) {
  return (
    <div className="mt-20">
      <h2 className="text-center text-2xl font-bold tracking-tight text-foreground">
        What you get on each plan
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-sm leading-relaxed text-muted-foreground">
        Both plans play the same engine and ask the same tutor. Pro lifts the limits on the parts
        that cost real money to run — the tutor's answers, transcription, and engine time.
      </p>

      {/* Wide content scrolls inside its own box rather than the page. */}
      <div className="mx-auto mt-8 max-w-4xl overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[520px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-secondary/40">
              <th className="px-6 py-4 text-sm font-semibold text-foreground">Feature</th>
              <th className="w-40 px-6 py-4 text-center text-sm font-semibold text-foreground">
                Free
              </th>
              <th className="w-40 px-6 py-4 text-center text-sm font-semibold text-accent-violet">
                Pro
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={row.feature}
                className={i === rows.length - 1 ? '' : 'border-b border-border/60'}
              >
                <td className="px-6 py-3.5 text-sm text-muted-foreground">{row.feature}</td>
                <td className="px-6 py-3.5 text-center">
                  <Cell value={row.free} accent={false} />
                </td>
                <td className="bg-primary/[0.04] px-6 py-3.5 text-center">
                  <Cell value={row.pro} accent />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {usage && usage.tutor_messages.limit !== null && (
        <p className="mt-4 text-center text-sm text-muted-foreground">
          You have used {usage.tutor_messages.used} of {usage.tutor_messages.limit} tutor messages
          and {usage.voice_turns.used} of {usage.voice_turns.limit} voice turns this month.
        </p>
      )}
    </div>
  )
}

export default ComparisonTable
