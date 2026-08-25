import { Brain, ChevronsRight, Crosshair, MapPin, Star, TriangleAlert, User, Bot } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { DIFFICULTIES, DIFFICULTY_INFO } from '@/lib/difficulty'
import type { Difficulty } from '@/types'
import type { AnalysisSummary } from '@/hooks/use-analysis'
import type { MoveAnalysis, MoveClassification } from '@/types'
import './game-panels.css'

type Accent = 'human' | 'ai'

const accentClass: Record<Accent, string> = { human: 'gp-human', ai: 'gp-ai' }

function PanelTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="gp-accent text-[11px] font-semibold tracking-[0.16em] uppercase">{children}</p>
  )
}

/* Rating is unavailable, so the strength bars stay inert rather than implying
   a level we don't have. */
function StrengthBars() {
  return (
    <span className="flex items-end gap-[3px]" aria-hidden>
      {[5, 8, 11, 14].map((h) => (
        <span
          key={h}
          className="w-[3px] rounded-xs bg-current opacity-25"
          style={{ height: h }}
        />
      ))}
    </span>
  )
}

export function PlayerCard({
  accent,
  name,
  isTurn,
}: {
  accent: Accent
  name: string
  isTurn: boolean
}) {
  const Icon = accent === 'human' ? User : Bot
  const alignRight = accent === 'ai'

  return (
    <div className={`${accentClass[accent]} gp-panel ${isTurn ? 'gp-panel--active' : ''} p-3`}>
      <div className={`flex items-center gap-3 ${alignRight ? 'flex-row-reverse' : ''}`}>
        <span className="gp-avatar flex size-11 shrink-0 items-center justify-center">
          <Icon className="gp-accent size-5" strokeWidth={1.75} />
        </span>
        <div className={`min-w-0 ${alignRight ? 'text-right' : ''}`}>
          <p className="gp-accent truncate text-xl font-bold tracking-wide">{name}</p>
          <div
            className={`mt-1 flex items-center gap-2 text-[#8b9bb8] ${alignRight ? 'flex-row-reverse' : ''}`}
          >
            <span className="text-xs">unrated</span>
            <StrengthBars />
          </div>
        </div>
      </div>

      <hr className="gp-rule my-3" />

      {/* Timers aren't a feature yet, so the slot shows infinity instead of a clock. */}
      <div className="gp-well py-2 text-center" title="Timed games are not available yet">
        <span className="gp-digits text-[2.6rem] leading-[1.15] font-light">∞</span>
      </div>
    </div>
  )
}

const glyphs: Record<string, { w: string; b: string }> = {
  p: { w: '♙', b: '♟' },
  n: { w: '♘', b: '♞' },
  b: { w: '♗', b: '♝' },
  r: { w: '♖', b: '♜' },
  q: { w: '♕', b: '♛' },
}

const order = ['p', 'n', 'b', 'r', 'q']

export function CapturedPanel({
  accent,
  pieces,
  color,
}: {
  accent: Accent
  pieces: string[]
  color: 'w' | 'b'
}) {
  const sorted = [...pieces].sort((x, y) => order.indexOf(x) - order.indexOf(y))

  return (
    <div className={`${accentClass[accent]} gp-panel p-3`}>
      <PanelTitle>Captured</PanelTitle>
      <hr className="gp-rule mt-2.5 mb-2" />
      <div className="min-h-8">
        {sorted.length === 0 ? (
          <p className="py-1 text-xs text-[#5f6f8c]">None yet</p>
        ) : (
          <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
            {sorted.map((piece, i) => (
              <span
                key={`${piece}-${i}`}
                className={`gp-piece text-2xl leading-none ${
                  color === 'w' ? 'gp-piece--light' : 'gp-piece--dark'
                }`}
              >
                {glyphs[piece]?.[color]}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

const CLASSIFICATION_STYLE: Record<MoveClassification, { label: string; tint: string }> = {
  good: { label: 'Good', tint: 'text-emerald-400' },
  inaccuracy: { label: 'Inaccuracy', tint: 'text-yellow-400' },
  mistake: { label: 'Mistake', tint: 'text-orange-400' },
  blunder: { label: 'Blunder', tint: 'text-red-400' },
}

export function StatsPanel({ summary }: { summary: AnalysisSummary }) {
  const rows = [
    { icon: Crosshair, label: 'Accuracy', value: summary.accuracy === null ? '—' : `${summary.accuracy}%`, tint: 'text-[#c7d3e6]' },
    { icon: Star, label: 'Good moves', value: summary.analysed ? summary.good : '—', tint: CLASSIFICATION_STYLE.good.tint },
    { icon: TriangleAlert, label: 'Mistakes', value: summary.analysed ? summary.mistakes : '—', tint: CLASSIFICATION_STYLE.mistake.tint },
    { icon: MapPin, label: 'Blunders', value: summary.analysed ? summary.blunders : '—', tint: CLASSIFICATION_STYLE.blunder.tint },
  ]

  return (
    <div className="gp-human gp-panel p-3">
      <PanelTitle>Game stats</PanelTitle>
      <hr className="gp-rule mt-2.5 mb-2.5" />
      <ul className="flex flex-col gap-2.5">
        {rows.map(({ icon: Icon, label, value, tint }) => (
          <li key={label} className="flex items-center gap-2 text-xs">
            <Icon className="size-3.5 shrink-0 text-[#4d5d7a]" strokeWidth={1.75} />
            <span className="tracking-wide text-[#8b9bb8] uppercase">{label}</span>
            <span className={`ml-auto font-semibold ${value === '—' ? 'text-[#5f6f8c]' : tint}`}>
              {value}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 text-[11px] leading-relaxed text-[#5f6f8c]">
        {summary.analysed
          ? `Engine-reviewed ${summary.analysed} of your moves.`
          : 'Analysing your moves…'}
      </p>
    </div>
  )
}

const DOTS = 16

export function ThinkingPanel({ isThinking }: { isThinking: boolean }) {
  return (
    <div className="gp-ai gp-panel p-3">
      <PanelTitle>{isThinking ? 'AI thinking…' : 'AI idle'}</PanelTitle>
      <hr className="gp-rule mt-2.5 mb-3" />
      <div className="flex justify-center pb-1">
        <div className="relative size-24">
          {Array.from({ length: DOTS }, (_, i) => (
            <span
              key={i}
              className={`gp-dot ${isThinking ? 'gp-dot--live' : ''}`}
              style={{
                transform: `rotate(${(360 / DOTS) * i}deg) translateY(-44px)`,
                animationDelay: `${(-1.7 / DOTS) * i}s`,
              }}
            />
          ))}
          <Brain
            className={`absolute top-1/2 left-1/2 size-9 -translate-x-1/2 -translate-y-1/2 ${
              isThinking ? 'gp-accent' : 'text-[#3d4c68]'
            }`}
            strokeWidth={1.25}
          />
        </div>
      </div>
    </div>
  )
}

export function MoveList({
  history,
  analysis,
  activePly,
  isReviewing,
  onSelectPly,
  onReturnToLive,
}: {
  history: string[]
  analysis: MoveAnalysis[]
  activePly: number
  isReviewing: boolean
  onSelectPly: (ply: number) => void
  onReturnToLive: () => void
}) {
  const pairs = []
  for (let i = 0; i < history.length; i += 2) {
    pairs.push({ number: i / 2 + 1, white: history[i], black: history[i + 1] })
  }

  return (
    <div className="shrink-0 px-3 pb-3 sm:px-4 sm:pb-4">
      <div className="gp-human gp-panel px-4 py-3">
        <div className="flex items-center gap-3">
          <PanelTitle>Move list</PanelTitle>
          {isReviewing && (
            <button
              type="button"
              onClick={onReturnToLive}
              className="ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold tracking-wide text-[#e2b96f] uppercase transition-colors hover:bg-[#e2b96f]/10"
            >
              Return to live
              <ChevronsRight className="size-3.5" strokeWidth={2.25} />
            </button>
          )}
        </div>
        <hr className="gp-rule mt-2.5 mb-2" />
        <div className="overflow-x-auto">
          {pairs.length === 0 ? (
            <p className="py-1 text-sm text-[#5f6f8c]">No moves yet — white to play.</p>
          ) : (
            <ol className="flex items-center gap-4 py-1 text-sm whitespace-nowrap">
              {pairs.map((pair, pairIndex) => {
                const whitePly = pairIndex * 2
                const blackPly = whitePly + 1
                return (
                  <li key={pair.number} className="flex items-center gap-2">
                    <span className="text-[#5f6f8c]">{pair.number}.</span>
                    <Move
                      san={pair.white}
                      ply={whitePly}
                      activePly={activePly}
                      classification={analysis[whitePly]?.classification}
                      onSelect={onSelectPly}
                    />
                    {pair.black && (
                      <Move
                        san={pair.black}
                        ply={blackPly}
                        activePly={activePly}
                        classification={analysis[blackPly]?.classification}
                        onSelect={onSelectPly}
                      />
                    )}
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  )
}

/* A dot rather than recolouring the move itself, so the cursor highlight stays
   readable underneath it. */
const DOT_COLOUR: Record<MoveClassification, string> = {
  good: '',
  inaccuracy: 'bg-yellow-400',
  mistake: 'bg-orange-400',
  blunder: 'bg-red-400',
}

function Move({
  san,
  ply,
  activePly,
  classification,
  onSelect,
}: {
  san: string
  ply: number
  activePly: number
  classification?: MoveClassification
  onSelect: (ply: number) => void
}) {
  const isCursor = ply === activePly
  // Moves the game has played but the cursor has not reached yet.
  const isAhead = ply > activePly
  const dot = classification ? DOT_COLOUR[classification] : ''

  return (
    <button
      type="button"
      onClick={() => onSelect(ply)}
      title={classification ? CLASSIFICATION_STYLE[classification].label : 'Jump to this move'}
      aria-current={isCursor ? 'true' : undefined}
      className={`relative rounded px-1.5 py-0.5 font-medium transition-colors ${
        isCursor
          ? 'bg-[#12a5ff] text-[#03101d] shadow-[0_0_16px_-2px_rgba(18,165,255,0.75)]'
          : isAhead
            ? 'text-[#5f6f8c] hover:bg-white/5 hover:text-[#8b9bb8]'
            : 'text-[#c7d3e6] hover:bg-white/5'
      }`}
    >
      {san}
      {dot && (
        <span
          className={`absolute -top-0.5 -right-0.5 size-1.5 rounded-full ${dot}`}
          aria-hidden
        />
      )}
      {classification && classification !== 'good' && (
        <span className="sr-only"> ({CLASSIFICATION_STYLE[classification].label})</span>
      )}
    </button>
  )
}

export function RailButton({
  icon: Icon,
  label,
  accent = 'human',
  onClick,
  disabled,
  title,
}: {
  icon: LucideIcon
  label: string
  accent?: Accent
  onClick?: () => void
  disabled?: boolean
  title?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`${accentClass[accent]} gp-panel gp-panel--sm gp-btn flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold tracking-wide whitespace-nowrap text-[#c7d3e6] uppercase transition-shadow disabled:cursor-not-allowed lg:w-full`}
    >
      <Icon className="size-4 shrink-0" strokeWidth={1.75} />
      {label}
    </button>
  )
}

export function DifficultyPanel({
  value,
  onChange,
  disabled,
}: {
  value: Difficulty
  onChange: (difficulty: Difficulty) => void
  disabled?: boolean
}) {
  return (
    <div className="gp-ai gp-panel p-3">
      <PanelTitle>AI strength</PanelTitle>
      <hr className="gp-rule mt-2.5 mb-2.5" />
      <div className="flex flex-col gap-1.5">
        {DIFFICULTIES.map((level) => {
          const isActive = level === value
          return (
            <button
              key={level}
              type="button"
              onClick={() => onChange(level)}
              disabled={disabled}
              title={DIFFICULTY_INFO[level].description}
              aria-pressed={isActive}
              className={`rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold tracking-wide uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                isActive
                  ? 'bg-[#12a5ff]/15 text-[#5cc3ff] shadow-[inset_0_0_0_1px_rgba(18,165,255,0.35)]'
                  : 'text-[#8b9bb8] hover:bg-white/5 hover:text-[#c7d3e6]'
              }`}
            >
              {DIFFICULTY_INFO[level].label}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-[#5f6f8c]">
        {DIFFICULTY_INFO[value].description}
      </p>
    </div>
  )
}
