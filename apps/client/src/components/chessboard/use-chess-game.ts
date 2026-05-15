import { Chess } from "chess.js";
import { useRef, useState } from "react";
import type { Square, Piece } from "react-chessboard/dist/chessboard/types";

function useChessGame() {
  const chessGameRef = useRef(new Chess())
  const chessGame = chessGameRef.current;

  const [chessPosition, setChessPosition] = useState(chessGame.fen())

  const makeRandomMove = () => {
    const possibleMoves = chessGame.moves();

    if (chessGame.isGameOver()) {
      return;
    }

    const randomMove =
      possibleMoves[Math.floor(Math.random() * possibleMoves.length)];

    chessGame.move(randomMove);

    setChessPosition(chessGame.fen());
  }

  const onPieceDrop = (sourceSquare: Square, targetSquare: Square, piece: Piece) => {
    console.log("sourceSquare", sourceSquare);
    console.log("targetSquare", targetSquare);
    console.log("piece", piece);

    if (!targetSquare) {
      return false;
    }

    try {
      chessGame.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: "q", // always promote to a queen for simplicity
      });

      setChessPosition(chessGame.fen());

      setTimeout(makeRandomMove, 500);

      return true;
    } catch {
      return false;
    }
  }

  return { chessPosition, onPieceDrop, isGameOver: chessGame.isGameOver() }
}

export default useChessGame;