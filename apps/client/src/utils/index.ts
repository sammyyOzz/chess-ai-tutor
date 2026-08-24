import { VerboseHistoryItem } from "../types"

export const getTurnFromFen = (fen: string): "w" | "b" => {
  return fen.split(" ")[1] as "w" | "b"
}

export const formatVerboseHistory = (verboseHistory: VerboseHistoryItem[]) => {
  return verboseHistory.map(item => item.lan)
}

// Assistant replies can embed board markup (see RenderMessage) — reading a raw FEN aloud is gibberish.
export const stripMessageMarkup = (content: string) =>
  content.replace(/<span class="fen-info">.*?<\/span>/g, " the current position ").trim()
