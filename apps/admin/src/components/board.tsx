/**
 * A static board, drawn from a FEN.
 *
 * Read-only, so it does not pull in react-chessboard the way the player app
 * does — nothing here is dragged, and the interactive board brings its own
 * drag-and-drop machinery along with it.
 */

/* The solid glyphs for BOTH sides, with colour doing the telling-apart.
   Unicode's own outline set (♔♕♖) versus solid set (♚♛♜) looks like the
   obvious way to split them, but most UI fonts draw the two sets at different
   weights and the pair ends up reading as one muddle at board size. One shape
   per piece, two very different fills, is legible at any size. */
const PIECES: Record<string, string> = {
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

/* The squares sit well clear of both piece fills. A darker board looked
   closer to the app's surface, but it left the black pieces sitting on an
   almost-matching square and only their outline read. */
const SQUARE_LIGHT = '#5c657d'
const SQUARE_DARK = '#39415a'
const PIECE_WHITE = '#ffffff'
const PIECE_BLACK = '#080a12'

/** The placement field of a FEN, expanded to 64 squares, rank 8 first. */
function squares(fen: string): (string | null)[] {
  const placement = fen.split(' ')[0] ?? ''
  const board: (string | null)[] = []

  for (const char of placement) {
    if (char === '/') continue
    if (char >= '1' && char <= '8') {
      board.push(...Array<null>(Number(char)).fill(null))
    } else {
      board.push(char)
    }
  }

  // A malformed FEN should show a short board rather than throw the page away.
  return board.slice(0, 64)
}

export function Board({ fen, highlight }: { fen: string; highlight?: [string, string] }) {
  const board = squares(fen)
  const marked = new Set(highlight ?? [])

  return (
    <div className="w-full max-w-[320px]">
      <div className="grid aspect-square grid-cols-8 overflow-hidden rounded-lg border border-border">
        {board.map((piece, index) => {
          const file = index % 8
          const rank = 8 - Math.floor(index / 8)
          const name = `${FILES[file]}${rank}`
          const isLight = (file + Math.floor(index / 8)) % 2 === 0
          const isWhite = !!piece && piece === piece.toUpperCase()

          return (
            <div
              key={name}
              title={name}
              className="relative flex items-center justify-center text-[30px] leading-none select-none"
              style={{
                backgroundColor: marked.has(name)
                  ? 'rgba(79,105,255,0.45)'
                  : isLight
                    ? SQUARE_LIGHT
                    : SQUARE_DARK,
              }}
            >
              {piece && (
                <span
                  style={{
                    color: isWhite ? PIECE_WHITE : PIECE_BLACK,
                    /* The fill has to be what the eye reads, so the outline is
                       kept to a hairline — a heavier stroke on a 30px glyph
                       covers most of the piece and a black one starts looking
                       white. It exists only to keep the edge crisp against a
                       square of similar tone. */
                    WebkitTextStroke: `0.4px ${isWhite ? 'rgba(8,10,18,0.55)' : 'rgba(255,255,255,0.45)'}`,
                  }}
                >
                  {PIECES[piece.toLowerCase()] ?? piece}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
