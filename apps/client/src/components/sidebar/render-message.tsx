import { useRef } from "react"
import { Chess } from "chess.js"

interface RenderMessageProps {
  content: string
}

const pieceMap: Record<string, string> = {
  "K": "♔", "Q": "♕", "R": "♖", "B": "♗", "N": "♘", "P": "♙",
  "k": "♚", "q": "♛", "r": "♜", "b": "♝", "n": "♞", "p": "♟",
}

const files = ["a", "b", "c", "d", "e", "f", "g", "h"]
const CELL = "28px"

const ChessBoard = ({ game }: { game: Chess }) => {
  const board = game.board()

  return (
    <div style={{ fontFamily: "monospace", display: "inline-block", marginTop: "10px" }}>
      {board.map((row, rowIndex) => (
        <div key={rowIndex} style={{ display: "flex", alignItems: "center" }}>
          <span style={{ width: "20px", textAlign: "right", marginRight: "6px", color: "#a0a0a0", userSelect: "none" }}>
            {8 - rowIndex}
          </span>
          <span style={{ marginRight: "4px", color: "#a0a0a0" }}>|</span>
          {row.map((square, colIndex) => (
            <span
              key={colIndex}
              style={{ width: CELL, textAlign: "center", display: "inline-block", fontSize: "16px" }}
            >
              {square
                ? pieceMap[square.color === "w" ? square.type.toUpperCase() : square.type]
                : "."}
            </span>
          ))}
          <span style={{ marginLeft: "4px", color: "#a0a0a0" }}>|</span>
        </div>
      ))}
      <div style={{ display: "flex", alignItems: "center" }}>
        <span style={{ width: "20px", marginRight: "6px" }} />
        <span style={{ marginRight: "4px", visibility: "hidden" }}>|</span>
        {files.map(file => (
          <span
            key={file}
            style={{ width: CELL, textAlign: "center", display: "inline-block", color: "#a0a0a0", userSelect: "none" }}
          >
            {file}
          </span>
        ))}
      </div>
    </div>
  )
}

export function RenderMessage({ content }: RenderMessageProps) {
  const chessGameRef = useRef(new Chess())
  const game = chessGameRef.current

  const fenPattern = /<span class="fen-info">(.*?)<\/span>/
  const match = content.match(fenPattern)

  let hasBoard = false

  if (match) {
    const fen = match[1]
    try {
      game.load(fen)
      hasBoard = true
    } catch {
      hasBoard = false
    }
  }

  const displayContent = content.replace(fenPattern, "").replace(/\s*[.,]\s*$/, "").trim()

  return (
    <div>
      <span>{displayContent}</span>
      {hasBoard && <ChessBoard game={game} />}
    </div>
  )
}