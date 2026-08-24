import { Users, TrendingUp, Trophy, Cpu } from 'lucide-react'

const stats = [
  { icon: Users, value: '50,000+', label: 'Active Players' },
  { icon: TrendingUp, value: '2M+', label: 'Games Played' },
  { icon: Trophy, value: '15,000+', label: 'Tournaments Joined' },
  { icon: Cpu, value: 'AI Engine', label: 'Powered by Advanced AI' },
]

function StatsBar() {
  return (
    <section className="mx-auto max-w-[1600px] px-6 lg:px-10 py-6">
      <div className="grid divide-y divide-border rounded-2xl border border-border bg-card sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {stats.map(({ icon: Icon, value, label }) => (
          <div key={label} className="flex items-center gap-4 px-8 py-7">
            <Icon className="size-7 text-accent-violet" strokeWidth={1.5} />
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
