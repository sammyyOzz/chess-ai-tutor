import { Chessboard as ReactChessboard } from "react-chessboard";
import useChessGame from "./use-chess-game";

export function Chessboard() {
  const { chessPosition, onPieceDrop } = useChessGame()

  return (
    <div style={{ width: "100%", maxWidth: "600px" }}>
      <ReactChessboard position={chessPosition} onPieceDrop={onPieceDrop} />
    </div>
  );
}