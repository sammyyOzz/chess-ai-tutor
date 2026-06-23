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

const ChessBoard = ({ fen }: { fen: string }) => {
  const game = new Chess()
  try {
    game.load(fen)
  } catch {
    return null
  }

  const board = game.board()

  return (
    <div style={{ fontFamily: "monospace", display: "inline-block", marginTop: "10px", marginBottom: "10px" }}>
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
  const fenPattern = /<span class="fen-info">(.*?)<\/span>/g

  const parts: React.ReactNode[] = []
  let lastIndex = 0
  let match

  while ((match = fenPattern.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <span key={lastIndex} style={{ whiteSpace: "pre-wrap" }}>
          {content.slice(lastIndex, match.index)}
        </span>
      )
    }

    parts.push(
      <div key={match.index}>
        <ChessBoard fen={match[1]} />
      </div>
    )

    lastIndex = match.index + match[0].length
  }

  if (lastIndex < content.length) {
    parts.push(
      <span key={lastIndex} style={{ whiteSpace: "pre-wrap" }}>
        {content.slice(lastIndex)}
      </span>
    )
  }

  return <div>{parts}</div>
}