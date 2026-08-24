import { Chessboard as ReactChessboard } from "react-chessboard";
import { useChess } from "@/context/chess-context";

export function Chessboard() {
  const { chessPosition, onPieceDrop, isComputerMoveLoading } = useChess()

  return (
    <div className="relative h-full w-full">
      <ReactChessboard
        position={chessPosition}
        onPieceDrop={onPieceDrop}
        customBoardStyle={{
          borderRadius: "10px",
          boxShadow: "0 18px 40px rgba(0, 0, 0, 0.55)",
        }}
        customLightSquareStyle={{ backgroundColor: "#a8b5c7" }}
        customDarkSquareStyle={{ backgroundColor: "#46536b" }}
      />
      {isComputerMoveLoading && (
        <div className="pointer-events-none absolute inset-0 rounded-[10px] bg-[#0f1419]/30" />
      )}
    </div>
  );
}
