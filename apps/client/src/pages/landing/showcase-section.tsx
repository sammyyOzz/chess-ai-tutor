import { Apple } from 'lucide-react'
import ComingSoon from './coming-soon'
import GamePreview from './game-preview'

function GooglePlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
      <path fill="#34a853" d="M3.6 1.8 14.5 12 3.6 22.2A2 2 0 0 1 3 20.8V3.2c0-.5.2-1 .6-1.4Z" />
      <path fill="#fbbc04" d="M17.9 8.6 14.5 12l3.4 3.4 3.4-2a1.6 1.6 0 0 0 0-2.8l-3.4-2Z" />
      <path fill="#ea4335" d="M3.6 1.8A1.7 1.7 0 0 1 5 1.7l12.9 6.9L14.5 12 3.6 1.8Z" />
      <path fill="#4285f4" d="M3.6 22.2 14.5 12l3.4 3.4L5 22.3a1.7 1.7 0 0 1-1.4-.1Z" />
    </svg>
  )
}

/* The apps aren't built, so these are labelled rather than linked. */
function StoreButton({
  icon,
  caption,
  name,
}: {
  icon: React.ReactNode
  caption: string
  name: string
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed border-border bg-card px-5 py-3 opacity-70">
      {icon}
      <span className="text-left">
        <span className="block text-[10px] text-muted-foreground">{caption}</span>
        <span className="block text-sm font-semibold text-foreground">{name}</span>
      </span>
    </div>
  )
}

function ShowcaseSection() {
  return (
    <section id="play" className="mx-auto max-w-[1600px] px-6 lg:px-10 py-12">
      {/* The copy keeps its place beside the preview while there is still room
          for the tutor chat to stand as a column there. Below that it moves
          under, so the preview can have the width the real screen needs. */}
      <div className="grid items-center gap-12 2xl:grid-cols-[1.9fr_1fr]">
        <GamePreview />

        <div className="flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between 2xl:flex-col 2xl:items-start 2xl:gap-8">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">
              Play Anywhere
            </p>
            <h2 className="mt-3 text-4xl leading-tight font-bold tracking-tight text-foreground">
              The Whole Board, In Your Browser
            </h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground">
              The board, the tutor and your game analysis all run in the browser — on a laptop or
              a phone, with nothing to install. Native apps are on the way.
            </p>
          </div>

          <div className="shrink-0">
            <div className="flex items-center gap-3">
              <ComingSoon />
              <span className="text-xs text-muted-foreground">Mobile apps</span>
            </div>

            <div className="mt-4 flex flex-wrap gap-4">
              <StoreButton
                icon={<Apple className="size-6 text-foreground" />}
                caption="Download on the"
                name="App Store"
              />
              <StoreButton icon={<GooglePlayIcon />} caption="GET IT ON" name="Google Play" />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default ShowcaseSection
