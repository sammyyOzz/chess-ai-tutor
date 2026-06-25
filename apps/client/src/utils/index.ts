import { VerboseHistoryItem } from "../types"

export const getTurnFromFen = (fen: string): "w" | "b" => {
  return fen.split(" ")[1] as "w" | "b"
}

export const formatVerboseHistory = (verboseHistory: VerboseHistoryItem[]) => {
  return verboseHistory.map(item => item.lan)
}