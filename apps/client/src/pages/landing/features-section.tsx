import { Brain, GraduationCap, ChartColumn, Users } from 'lucide-react'

const features = [
  {
    icon: Brain,
    tint: 'bg-accent-violet/10 text-accent-violet',
    title: 'Advanced AI Engine',
    description:
      'Play against adaptive AI with multiple difficulty levels. Our AI learns and adapts to your style.',
  },
  {
    icon: GraduationCap,
    tint: 'bg-primary/10 text-primary',
    title: 'Learn & Improve',
    description:
      'Get instant analysis, hints, and detailed explanations for every move to level up your game.',
  },
  {
    icon: ChartColumn,
    tint: 'bg-emerald-500/10 text-emerald-400',
    title: 'Smart Analytics',
    description:
      'Track your progress, analyze your games, and discover your strengths and weaknesses.',
  },
  {
    icon: Users,
    tint: 'bg-accent-violet/10 text-accent-violet',
    title: 'Tournaments',
    description:
      'Compete in daily tournaments, climb the leaderboards, and earn exclusive rewards.',
  },
]

function FeaturesSection() {
  return (
    <section id="features" className="mx-auto max-w-[1600px] px-6 lg:px-10 py-16">
      <p className="text-center text-xs font-semibold tracking-[0.2em] text-primary uppercase">
        Powerful Features
      </p>
      <h2 className="mt-3 text-center text-4xl font-bold tracking-tight text-foreground">
        Everything You Need to Master Chess
      </h2>

      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {features.map(({ icon: Icon, tint, title, description }) => (
          <div
            key={title}
            className="rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40"
          >
            <div className={`flex size-11 items-center justify-center rounded-xl ${tint}`}>
              <Icon className="size-5" strokeWidth={1.75} />
            </div>
            <h3 className="mt-6 text-base font-semibold text-foreground">{title}</h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{description}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

export default FeaturesSection
