import { Chessboard as ReactChessboard } from "react-chessboard";
import { useChess } from "../../context/chess-context";

export function Chessboard() {
  const { chessPosition, onPieceDrop } = useChess()

  return (
    <div style={{ width: "100%", maxWidth: "600px" }}>
      <ReactChessboard position={chessPosition} onPieceDrop={onPieceDrop} />
    </div>
  );
}