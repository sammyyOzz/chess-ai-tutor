import { Chess } from "chess.js"
import { GameResult, VerboseHistoryItem } from "../types"

export const getTurnFromFen = (fen: string): "w" | "b" => {
  return fen.split(" ")[1] as "w" | "b"
}

export const formatVerboseHistory = (verboseHistory: VerboseHistoryItem[]) => {
  return verboseHistory.map(item => item.lan)
}

// Assistant replies can embed board markup (see RenderMessage) — reading a raw FEN aloud is gibberish.
export const stripMessageMarkup = (content: string) =>
  content.replace(/<span class="fen-info">.*?<\/span>/g, " the current position ").trim()

/** The player is always white, so outcomes are described from white's side. */
export const describeOutcome = (game: Chess): GameResult | null => {
  if (!game.isGameOver()) return null

  if (game.isCheckmate()) {
    // The side to move is the one that has been mated.
    return game.turn() === 'w'
      ? { outcome: 'loss', title: 'Checkmate', detail: 'The AI checkmated you.' }
      : { outcome: 'win', title: 'Checkmate', detail: 'You checkmated the AI.' }
  }

  if (game.isStalemate()) {
    return { outcome: 'draw', title: 'Stalemate', detail: 'No legal moves, but no check — the game is a draw.' }
  }

  if (game.isInsufficientMaterial()) {
    return { outcome: 'draw', title: 'Draw', detail: 'Neither side has enough material to checkmate.' }
  }

  if (game.isThreefoldRepetition()) {
    return { outcome: 'draw', title: 'Draw', detail: 'The same position occurred three times.' }
  }

  if (game.isDraw()) {
    return { outcome: 'draw', title: 'Draw', detail: 'Fifty moves passed with no capture or pawn move.' }
  }

  return { outcome: 'draw', title: 'Game over', detail: 'The game has ended.' }
}
