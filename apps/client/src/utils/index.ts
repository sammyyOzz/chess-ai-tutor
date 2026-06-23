export const getTurnFromFen = (fen: string): "w" | "b" => {
  return fen.split(" ")[1] as "w" | "b"
}