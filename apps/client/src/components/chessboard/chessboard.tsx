import { Chessboard as ReactChessboard } from "react-chessboard";
import { useChess } from "../../context/chess-context";

export function Chessboard() {
  const { chessPosition, onPieceDrop, isComputerMoveLoading } = useChess()

  return (
    <div style={{ width: "100%", maxWidth: "600px", position: "relative" }}>
      <ReactChessboard position={chessPosition} onPieceDrop={onPieceDrop} />
      {isComputerMoveLoading && (
        <p style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", color: "black" }}>Loading...</p>
      )}
    </div>
  );
}