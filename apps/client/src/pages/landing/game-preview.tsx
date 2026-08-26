import {
  Bot,
  Brain,
  Crosshair,
  MapPin,
  Plus,
  Redo2,
  Star,
  TriangleAlert,
  Undo2,
  User,
  X,
} from 'lucide-react'
import { DIFFICULTY_INFO } from '@/lib/difficulty'
import '@/pages/game/game-panels.css'
import '@/components/sidebar/sidebar.css'

/* A scaled-down replica of the real game screen, built from the same panel
   system (game-panels.css) and the same board colours, so the landing page
   shows what a visitor actually gets. Static: no chess engine here. */

// Scotch Game after 6...bxc6 — white to move. Uppercase is white.
const position = [
  'r.bqk..r',
  'p.pp.ppp',
  '..p..n..',
  '........',
  '.b..P...',
  '..N.....',
  'PPP..PPP',
  'R.BQKB.R',
]

const glyphs: Record<string, string> = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
}

// The light-square bishop is picked up, so its legal squares are marked — the
// same hints the real board draws.
const SELECTED_SQUARE = 'f1'
const LEGAL_SQUARES = new Set(['e2', 'd3', 'c4', 'b5', 'a6'])

const ACCENT = '226, 185, 111' // the board's gold, as rgb parts for alpha use

const moves = [
  { number: 1, white: 'e4', black: 'e5' },
  { number: 2, white: 'Nf3', black: 'Nc6' },
  { number: 3, white: 'd4', black: 'exd4' },
  { number: 4, white: 'Nxd4', black: 'Nf6' },
  { number: 5, white: 'Nc3', black: 'Bb4' },
  { number: 6, white: 'Nxc6', black: 'bxc6' },
]

// White's 5th move, marked the way the engine marks a mistake in the real list.
const MISTAKE_PLY = 8
const CURSOR_PLY = 11

/* Voice mode transcribes what you say into the chat, so the questions read as
   spoken ones. The exchange is about the move the list marks as a mistake. */
const chat = [
  { role: 'user', text: 'Why was Nc3 a mistake?' },
  {
    role: 'assistant',
    text: 'It let Black play Bb4 and pin your knight to the king. Taking on c6 first keeps that from happening.',
  },
  { role: 'user', text: 'What do I do about the pin now?' },
  {
    role: 'assistant',
    text: 'Bd3 develops and breaks the pin next move. a3 asks the bishop the question straight away.',
  },
]

// Varied peaks, so the waveform reads as speech — as in the real voice panel.
const BAR_PEAKS = [0.35, 0.62, 0.9, 0.55, 1, 0.72, 0.45, 0.88, 0.6, 0.98, 0.5, 0.75, 0.4]

const railButtons = [
  { icon: Plus, label: 'New game' },
  { icon: Undo2, label: 'Undo' },
  { icon: Redo2, label: 'Redo' },
]

const stats = [
  { icon: Crosshair, label: 'Accuracy', value: '82%', tint: 'text-[#c7d3e6]' },
  { icon: Star, label: 'Good moves', value: '5', tint: 'text-emerald-400' },
  { icon: TriangleAlert, label: 'Mistakes', value: '1', tint: 'text-orange-400' },
  { icon: MapPin, label: 'Blunders', value: '0', tint: 'text-red-400' },
]

function Title({ children }: { children: React.ReactNode }) {
  return (
    <p className="gp-accent text-[9px] font-semibold tracking-[0.14em] uppercase">{children}</p>
  )
}

/* Ratings don't exist in the app, so the bars stay inert here too. */
function StrengthBars() {
  return (
    <span className="flex items-end gap-[2px]" aria-hidden>
      {[4, 6, 8, 10].map((h) => (
        <span key={h} className="w-[2px] rounded-xs bg-current opacity-25" style={{ height: h }} />
      ))}
    </span>
  )
}

function PlayerCard({
  accent,
  name,
  isTurn,
}: {
  accent: 'gp-human' | 'gp-ai'
  name: string
  isTurn: boolean
}) {
  const Icon = accent === 'gp-human' ? User : Bot
  const alignRight = accent === 'gp-ai'

  return (
    <div className={`${accent} gp-panel ${isTurn ? 'gp-panel--active' : ''} h-full p-2.5 @xl:h-auto`}>
      <div className={`flex items-center gap-2 ${alignRight ? 'flex-row-reverse' : ''}`}>
        <span className="gp-avatar flex size-8 shrink-0 items-center justify-center">
          <Icon className="gp-accent size-4" strokeWidth={1.75} />
        </span>
        <div className={`min-w-0 ${alignRight ? 'text-right' : ''}`}>
          <p className="gp-accent truncate text-sm font-bold tracking-wide">{name}</p>
          <div
            className={`mt-0.5 flex items-center gap-1.5 text-[#8b9bb8] ${alignRight ? 'flex-row-reverse' : ''}`}
          >
            <span className="text-[10px]">unrated</span>
            <StrengthBars />
          </div>
        </div>
      </div>

      <hr className="gp-rule my-2" />

      {/* Games have no clock yet, so the slot shows infinity — as it does in play. */}
      <div className="gp-well py-1 text-center">
        <span className="gp-digits text-2xl leading-snug font-light">∞</span>
      </div>
    </div>
  )
}

function CapturedPanel({ accent, pieces }: { accent: 'gp-human' | 'gp-ai'; pieces: string[] }) {
  return (
    <div className={`${accent} gp-panel p-2.5`}>
      <Title>Captured</Title>
      <hr className="gp-rule mt-2 mb-1.5" />
      <div className="flex items-center gap-1">
        {pieces.map((piece, i) => (
          <span
            key={`${piece}-${i}`}
            className={`gp-piece text-lg leading-none ${
              accent === 'gp-human' ? 'gp-piece--dark' : 'gp-piece--light'
            }`}
          >
            {glyphs[piece]}
          </span>
        ))}
      </div>
    </div>
  )
}

const DOTS = 16

/* Its own container, so a square's glyph is sized against the board rather than
   the whole preview — the board is capped, the preview is not. */
function Board() {
  return (
    <div className="@container grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-md shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
      {position.map((rank, r) =>
        [...rank].map((piece, f) => {
          const square = `${'abcdefgh'[f]}${8 - r}`
          const isLight = (r + f) % 2 === 0

          return (
            <div
              key={square}
              className="flex items-center justify-center"
              style={{
                background: isLight ? '#a8b5c7' : '#46536b',
                ...(LEGAL_SQUARES.has(square) && {
                  backgroundImage: `radial-gradient(circle, rgba(${ACCENT}, 0.65) 18%, transparent 19%)`,
                }),
                ...(square === SELECTED_SQUARE && {
                  boxShadow: `inset 0 0 0 2px rgba(${ACCENT}, 0.9)`,
                }),
              }}
            >
              <span
                className="text-[9cqw] leading-none"
                style={{
                  color: piece === piece.toUpperCase() ? '#f4f7fb' : '#151b26',
                  filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.45))',
                }}
              >
                {glyphs[piece.toLowerCase()] ?? ''}
              </span>
            </div>
          )
        }),
      )}
    </div>
  )
}

/* The tutor chat, mid voice-mode conversation. The voice panel below the
   messages is the real one (sidebar.css), animation and all; the bubbles are
   rebuilt at preview scale, since the live ones are sized for a 450px column. */
function ChatSidebar() {
  return (
    <aside className="order-4 flex h-[340px] flex-col overflow-hidden rounded-xl border border-[#0f3460] bg-[#16213e] @3xl:h-auto @3xl:w-[24%] @3xl:shrink-0">
      <div className="shrink-0 p-2.5 pb-0">
        <span
          aria-hidden
          className="flex size-5 items-center justify-center rounded bg-[#0f3460] text-[10px] text-[#e2b96f]"
        >
          →
        </span>
      </div>

      {/* Newest at the bottom, as the live chat scrolls. What runs off the top
          is faded rather than cut, so the clipping reads as scrollback. */}
      <div
        className="flex min-h-0 flex-1 flex-col justify-end gap-2 overflow-hidden p-2.5"
        style={{ maskImage: 'linear-gradient(to bottom, transparent, #000 28px)' }}
      >
        {chat.map((message) => (
          <div
            key={message.text}
            className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <p
              className={`max-w-[85%] rounded-2xl px-2.5 py-1.5 text-[10px] leading-relaxed text-[#e0e0e0] ${
                message.role === 'user'
                  ? 'rounded-br-sm bg-[#0f3460]'
                  : 'rounded-bl-sm border border-[#0f3460] bg-[#16213e]'
              }`}
            >
              {message.text}
            </p>
          </div>
        ))}
      </div>

      {/* The live panel takes a third of a full-height sidebar; this column is
          much shorter, so it is sized by its contents instead. */}
      <div className="voice-panel voice-panel--listening" style={{ flex: '0 0 auto' }}>
        <div className="voice-panel-aura" aria-hidden />
        <div className="voice-panel-grid" aria-hidden />

        <div className="voice-wave" aria-hidden>
          {BAR_PEAKS.map((peak, index) => (
            <span
              key={index}
              className="voice-wave-bar"
              style={{ ['--peak' as string]: peak, ['--delay' as string]: `${index * 150}ms` }}
            />
          ))}
        </div>

        <div className="voice-panel-status">
          <span className="voice-panel-dot" />
          Listening
        </div>

        <p className="voice-panel-hint">Speak naturally — I'll reply when you pause</p>

        <span className="voice-panel-exit">
          <X size={13} />
          Exit voice mode
          <kbd>Esc</kbd>
        </span>
      </div>
    </aside>
  )
}

function MoveList() {
  return (
    <div className="gp-human gp-panel px-3 py-2">
      <Title>Move list</Title>
      <hr className="gp-rule mt-2 mb-1.5" />
      {/* The live list scrolls sideways; here it wraps, so the whole game — and
          the cursor on the last move — stays visible in a narrower column. */}
      <ol className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] whitespace-nowrap">
        {moves.map((pair, i) => {
          const whitePly = i * 2
          return (
            <li key={pair.number} className="flex items-center gap-1.5">
              <span className="text-[#5f6f8c]">{pair.number}.</span>
              <Move san={pair.white} ply={whitePly} />
              <Move san={pair.black} ply={whitePly + 1} />
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Move({ san, ply }: { san: string; ply: number }) {
  const isCursor = ply === CURSOR_PLY

  return (
    <span
      className={`relative rounded px-1 py-0.5 font-medium ${
        isCursor
          ? 'bg-[#12a5ff] text-[#03101d] shadow-[0_0_16px_-2px_rgba(18,165,255,0.75)]'
          : 'text-[#c7d3e6]'
      }`}
    >
      {san}
      {ply === MISTAKE_PLY && (
        <span
          className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-orange-400"
          aria-hidden
        />
      )}
    </span>
  )
}

function GamePreview() {
  return (
    <div
      className="@container rounded-2xl border border-border p-2.5"
      style={{
        background: 'radial-gradient(120% 80% at 50% 0%, #0a1524 0%, #050c14 55%, #03080e 100%)',
      }}
    >
      <div className="flex flex-col gap-2.5 @3xl:flex-row">
        {/* Each wrapper dissolves once its children can stand as columns of the
            row outside it: the player cards at @xl, the board group at @3xl,
            where the chat joins them. */}
        <div className="flex flex-col gap-2.5 @xl:flex-row @3xl:contents">
          <div className="flex gap-2.5 @xl:contents">
          <aside
            className="gp-rail gp-human flex flex-1 flex-col gap-2.5 @xl:order-1 @xl:w-[124px] @7xl:w-[160px] @xl:flex-none @xl:shrink-0"
            style={{ ['--gp-wash-x' as string]: '20%' }}
          >
            <PlayerCard accent="gp-human" name="You" isTurn />

            <div className="hidden @xl:block">
              <CapturedPanel accent="gp-human" pieces={['p', 'n']} />
            </div>

            <div className="gp-human gp-panel hidden p-2.5 @xl:block">
              <Title>Game stats</Title>
              <hr className="gp-rule mt-2 mb-2" />
              <ul className="flex flex-col gap-1.5">
                {stats.map(({ icon: Icon, label, value, tint }) => (
                  <li key={label} className="flex items-center gap-1.5 text-[10px]">
                    <Icon className="size-3 shrink-0 text-[#4d5d7a]" strokeWidth={1.75} />
                    <span className="truncate tracking-wide text-[#8b9bb8] uppercase">{label}</span>
                    <span className={`ml-auto font-semibold ${tint}`}>{value}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* The controls that sit at the foot of the rail in play. */}
            <div className="mt-auto hidden flex-col gap-2 pt-2.5 @xl:flex">
              {railButtons.map(({ icon: Icon, label }) => (
                <span
                  key={label}
                  className="gp-human gp-panel gp-panel--sm flex items-center gap-2 px-2.5 py-2 text-[10px] font-semibold tracking-wide whitespace-nowrap text-[#c7d3e6] uppercase"
                >
                  <Icon className="size-3.5 shrink-0" strokeWidth={1.75} />
                  {label}
                </span>
              ))}
            </div>
          </aside>

          <aside
            className="gp-rail gp-ai flex flex-1 flex-col gap-2.5 @xl:order-3 @xl:w-[124px] @7xl:w-[160px] @xl:flex-none @xl:shrink-0"
            style={{ ['--gp-wash-x' as string]: '80%' }}
          >
            <PlayerCard accent="gp-ai" name="AI" isTurn={false} />

            <div className="hidden @xl:block">
              <CapturedPanel accent="gp-ai" pieces={['p', 'n']} />
            </div>

            <div className="gp-ai gp-panel hidden p-2.5 @xl:block">
              <Title>AI idle</Title>
              <hr className="gp-rule mt-2 mb-2" />
              <div className="flex justify-center pb-0.5">
                <div className="relative size-16">
                  {Array.from({ length: DOTS }, (_, i) => (
                    <span
                      key={i}
                      className="gp-dot"
                      style={{ transform: `rotate(${(360 / DOTS) * i}deg) translateY(-30px)` }}
                    />
                  ))}
                  <Brain
                    className="absolute top-1/2 left-1/2 size-6 -translate-x-1/2 -translate-y-1/2 text-[#3d4c68]"
                    strokeWidth={1.25}
                  />
                </div>
              </div>
            </div>

            <div className="gp-ai gp-panel mt-auto hidden p-2.5 @xl:block">
              <Title>AI strength</Title>
              <hr className="gp-rule mt-2 mb-2" />
              <p className="text-[11px] font-semibold tracking-wide text-[#5cc3ff] uppercase">
                {DIFFICULTY_INFO.club.label}
              </p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-[#5f6f8c]">
                {DIFFICULTY_INFO.club.description}
              </p>
            </div>
          </aside>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2.5 @xl:order-2">
            {/* The board is capped and centred, and the glow bleeding past it
                fills the gutters — as it does over the board in play. */}
            <div className="relative mx-auto w-full max-w-[560px]">
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-12 -z-10"
                style={{
                  background:
                    'radial-gradient(50% 50% at 50% 50%, rgba(30,90,160,0.18), transparent 70%)',
                }}
              />
              <Board />
            </div>
            <MoveList />
          </div>
        </div>

        <ChatSidebar />
      </div>
    </div>
  )
}

export default GamePreview
