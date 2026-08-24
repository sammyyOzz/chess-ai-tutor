import { Link } from 'react-router-dom'
import { ArrowRight, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import heroImage from '@/assets/images/hero-chess.png'

const avatars = [
  { initials: 'M', from: 'from-primary', to: 'to-accent-violet' },
  { initials: 'A', from: 'from-accent-violet', to: 'to-primary' },
  { initials: 'J', from: 'from-primary', to: 'to-sky-400' },
  { initials: 'L', from: 'from-accent-violet', to: 'to-fuchsia-500' },
]

function HeroSection() {
  return (
    <section id="home" className="mx-auto max-w-[1600px] px-6 pt-14 pb-10 lg:px-10">
      <div className="grid items-center gap-10 lg:grid-cols-2">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            Intelligent. Adaptive. Unstoppable.
          </p>

          <h1 className="mt-5 text-5xl leading-[1.1] font-bold tracking-tight text-foreground sm:text-6xl xl:text-7xl">
            The Most Intelligent{' '}
            <span className="bg-linear-to-r from-[#b3aefe] to-[#7d84fe] bg-clip-text text-transparent">
              AI Chess
            </span>{' '}
            Experience
          </h1>

          <p className="mt-6 max-w-md text-base leading-relaxed text-muted-foreground xl:max-w-lg xl:text-lg">
            Challenge our advanced AI engine, improve your skills, and enjoy chess like never
            before.
          </p>

          <div className="mt-8 flex flex-wrap gap-4">
            <Button
              asChild
              size="lg"
              className="h-12 gap-5 rounded-xl bg-linear-to-r from-[#4066f9] to-[#625bfa] px-6 text-sm font-bold text-white hover:opacity-90"
            >
              <Link to="/game">
                Play Against AI
                <ArrowRight className="size-[18px]" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-12 gap-5 rounded-xl border-[#474b59] bg-transparent px-6 text-sm font-bold dark:bg-transparent"
            >
              <a href="#demo">
                Watch Demo
                <span className="flex size-[18px] items-center justify-center rounded-full border border-current">
                  <Play className="size-2.5 fill-current" />
                </span>
              </a>
            </Button>
          </div>

          <div className="mt-9 flex items-center gap-3">
            <div className="flex -space-x-3">
              {avatars.map((avatar) => (
                <span
                  key={avatar.initials}
                  className={`flex size-9 items-center justify-center rounded-full bg-gradient-to-br ${avatar.from} ${avatar.to} text-[11px] font-semibold text-white ring-2 ring-[#c9cbd4]`}
                >
                  {avatar.initials}
                </span>
              ))}
            </div>
            <span className="text-sm text-muted-foreground">Join 50,000+ players worldwide</span>
          </div>
        </div>

        {/* The render bleeds past the container to the viewport edge, as in the design;
            its edges are faded in the asset itself so it dissolves into the background. */}
        <img
          src={heroImage}
          alt="A black chess king beside a glowing wireframe king"
          className="pointer-events-none -mr-6 w-[calc(100%+1.5rem)] max-w-none select-none lg:-mr-10 lg:w-[calc(100%+2.5rem)]"
        />
      </div>
    </section>
  )
}

export default HeroSection
