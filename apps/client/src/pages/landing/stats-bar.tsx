import { Cpu, Mic, Signal, Sparkles } from 'lucide-react'
import { DIFFICULTIES } from '@/lib/difficulty'

/* What the app actually does, rather than player counts it doesn't have. */
const stats = [
  { icon: Cpu, value: 'Stockfish', label: 'The engine behind every move' },
  { icon: Signal, value: `${DIFFICULTIES.length} levels`, label: 'Novice to Grandmaster' },
  { icon: Sparkles, value: 'Every move', label: 'Analysed and explained' },
  { icon: Mic, value: 'Voice or text', label: 'Ask the tutor either way' },
]

function StatsBar() {
  return (
    <section className="mx-auto max-w-[1600px] px-6 lg:px-10 py-6">
      <div className="grid divide-y divide-border rounded-2xl border border-border bg-card sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {stats.map(({ icon: Icon, value, label }) => (
          <div key={label} className="flex items-center gap-4 px-8 py-7">
            <Icon className="size-7 shrink-0 text-accent-violet" strokeWidth={1.5} />
            <div>
              <p className="text-xl font-bold text-foreground">{value}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

export default StatsBar
