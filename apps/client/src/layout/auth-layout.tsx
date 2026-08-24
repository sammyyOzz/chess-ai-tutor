import { Link } from 'react-router-dom'
import { ArrowLeft, Brain, ChartColumn, GraduationCap } from 'lucide-react'
import Logo from '@/pages/landing/logo'

const highlights = [
  {
    icon: Brain,
    tint: 'bg-accent-violet/10 text-accent-violet',
    title: 'Adaptive AI opponent',
    description: 'Plays at your level and sharpens as you improve.',
  },
  {
    icon: GraduationCap,
    tint: 'bg-primary/10 text-primary',
    title: 'Coaching on every move',
    description: 'Hints, analysis, and plain-English explanations.',
  },
  {
    icon: ChartColumn,
    tint: 'bg-emerald-500/10 text-emerald-400',
    title: 'Progress you can see',
    description: 'Track your strengths, weaknesses, and growth.',
  },
]

const avatars = [
  { initials: 'M', from: 'from-primary', to: 'to-accent-violet' },
  { initials: 'A', from: 'from-accent-violet', to: 'to-primary' },
  { initials: 'J', from: 'from-primary', to: 'to-sky-400' },
  { initials: 'L', from: 'from-accent-violet', to: 'to-fuchsia-500' },
]

/* A faint chessboard, faded out toward the edges so it reads as texture, not a grid. */
const boardPattern = {
  backgroundImage:
    'linear-gradient(45deg, #fff 25%, transparent 25% 75%, #fff 75%), linear-gradient(45deg, #fff 25%, transparent 25% 75%, #fff 75%)',
  backgroundSize: '96px 96px',
  backgroundPosition: '0 0, 48px 48px',
  maskImage: 'radial-gradient(120% 90% at 20% 15%, #000 0%, transparent 70%)',
  WebkitMaskImage: 'radial-gradient(120% 90% at 20% 15%, #000 0%, transparent 70%)',
}

function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="relative hidden overflow-hidden bg-linear-to-br from-[#171c3f] to-[#11162f] p-12 lg:flex lg:w-1/2 lg:flex-col lg:justify-between xl:p-16">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.04]" style={boardPattern} />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -left-28 size-[30rem] rounded-full bg-primary/20 blur-[130px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-32 -bottom-36 size-[28rem] rounded-full bg-accent-violet/20 blur-[130px]"
        />

        <Link to="/" className="relative w-fit">
          <Logo />
        </Link>

        <div className="relative max-w-md">
          <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            Your personal chess tutor
          </p>

          <h2 className="mt-5 text-4xl leading-[1.15] font-bold tracking-tight text-foreground xl:text-5xl">
            Every move,{' '}
            <span className="bg-linear-to-r from-[#b3aefe] to-[#7d84fe] bg-clip-text text-transparent">
              explained
            </span>
            .
          </h2>

          <p className="mt-5 text-base leading-relaxed text-muted-foreground">
            Sign in to play adaptive AI, review your games, and turn every mistake into the
            lesson that fixes it.
          </p>

          <ul className="mt-11 flex flex-col gap-6">
            {highlights.map(({ icon: Icon, tint, title, description }) => (
              <li key={title} className="flex items-start gap-4">
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tint}`}>
                  <Icon className="size-5" strokeWidth={1.75} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">{title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-3">
          <div className="flex -space-x-3">
            {avatars.map((avatar) => (
              <span
                key={avatar.initials}
                className={`flex size-9 items-center justify-center rounded-full bg-linear-to-br ${avatar.from} ${avatar.to} text-[11px] font-semibold text-white ring-2 ring-[#141930]`}
              >
                {avatar.initials}
              </span>
            ))}
          </div>
          <span className="text-sm text-muted-foreground">Join 50,000+ players worldwide</span>
        </div>
      </aside>

      <div className="flex w-full flex-col bg-background lg:w-1/2">
        <header className="flex items-center justify-between px-6 py-6 lg:px-10">
          <Link to="/" className="lg:hidden">
            <Logo />
          </Link>
          <Link
            to="/"
            className="ml-auto inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Back to home
          </Link>
        </header>

        <main className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="w-full max-w-sm">{children}</div>
        </main>
      </div>
    </div>
  )
}

export default AuthLayout
