import { Link } from 'react-router-dom'
import { ArrowRight, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'

function CtaSection() {
  return (
    <section className="mx-auto max-w-[1600px] px-6 lg:px-10 py-12">
      <div className="flex flex-col items-center gap-6 rounded-2xl border border-primary/25 bg-linear-to-r from-[#171c3f] to-[#11162f] px-8 py-10 md:flex-row md:justify-between">
        <div className="flex items-center gap-5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/20">
            <Sparkles className="size-5 text-accent-violet" />
          </span>
          <div>
            <h2 className="text-2xl font-bold text-foreground">Ready to Challenge the AI?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Start a game, ask why a move was bad, and get a straight answer.
            </p>
          </div>
        </div>

        <Button
          asChild
          size="lg"
          className="h-11 shrink-0 gap-2 rounded-xl bg-linear-to-r from-primary to-accent-violet px-6 text-sm text-white hover:opacity-90"
        >
          <Link to="/game">
            Start Playing Now
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>
    </section>
  )
}

export default CtaSection
