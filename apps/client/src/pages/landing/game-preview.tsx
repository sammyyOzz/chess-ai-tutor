const position = [
  ['r', '', 'b', 'q', 'k', 'b', '', 'r'],
  ['p', 'p', 'p', '', '', 'p', 'p', 'p'],
  ['', '', 'n', '', '', 'n', '', ''],
  ['', '', '', 'p', 'p', '', '', ''],
  ['', '', '', 'P', 'P', '', '', ''],
  ['', '', 'N', '', '', 'N', '', ''],
  ['P', 'P', 'P', '', '', 'P', 'P', 'P'],
  ['R', '', 'B', 'Q', 'K', 'B', '', 'R'],
]

const glyphs: Record<string, string> = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
}

const moveQuality = [
  { label: 'Great', count: 18, color: 'text-emerald-400' },
  { label: 'Good', count: 7, color: 'text-lime-400' },
  { label: 'Inaccuracy', count: 3, color: 'text-yellow-400' },
  { label: 'Mistake', count: 1, color: 'text-orange-400' },
  { label: 'Blunder', count: 0, color: 'text-red-400' },
]

function Player({ name, rating, time }: { name: string; rating: string; time: string }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent-violet text-[10px] font-semibold text-white">
          {name.slice(0, 2).toUpperCase()}
        </span>
        <div>
          <p className="text-[11px] font-medium whitespace-nowrap text-foreground">{name}</p>
          <p className="text-[9px] text-muted-foreground">&#9679; {rating}</p>
        </div>
      </div>
      <p className="text-sm font-semibold text-foreground">{time}</p>
    </div>
  )
}

function GamePreview() {
  return (
    <div className="rounded-2xl border border-border bg-card p-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,2.4fr)_minmax(0,1.3fr)]">
        <div className="flex items-start justify-between gap-4 py-2 sm:flex-col">
          <p className="text-[11px] font-semibold text-foreground">AI Chess</p>
          <Player name="AI Assistant" rating="1800" time="15:30" />
          <Player name="You" rating="1850" time="16:45" />
        </div>

        <div className="@container grid aspect-square grid-cols-8 overflow-hidden rounded-md">
          {position.map((rank, r) =>
            rank.map((piece, f) => (
              <div
                key={`${r}-${f}`}
                className="flex items-center justify-center"
                style={{ background: (r + f) % 2 === 0 ? '#63656a' : '#35353a' }}
              >
                <span
                  className="text-[9cqw] leading-none"
                  style={{ color: piece === piece.toUpperCase() ? '#f8fafc' : '#0b0e14' }}
                >
                  {glyphs[piece.toLowerCase()] ?? ''}
                </span>
              </div>
            )),
          )}
        </div>

        <div className="space-y-3 py-2">
          <p className="text-[10px] text-muted-foreground">Analysis</p>

          <div>
            <p className="text-lg font-bold text-emerald-400">+2.45</p>
            <p className="text-[9px] text-muted-foreground">White is winning</p>
          </div>

          <div>
            <p className="text-[9px] text-muted-foreground">Best Move</p>
            <p className="text-[11px] font-medium text-foreground">&#9815;f7+</p>
          </div>

          <div className="space-y-1">
            <p className="text-[9px] text-muted-foreground">Move Quality</p>
            {moveQuality.map(({ label, count, color }) => (
              <div key={label} className="flex justify-between text-[10px]">
                <span className={color}>{label}</span>
                <span className={color}>{count}</span>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="w-full rounded-md bg-primary py-1.5 text-[10px] font-medium text-primary-foreground"
          >
            Full Analysis
          </button>
        </div>
      </div>
    </div>
  )
}

export default GamePreview
