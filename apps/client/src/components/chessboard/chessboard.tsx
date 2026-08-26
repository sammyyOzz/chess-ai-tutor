import { useEffect, useMemo, useState } from "react";
import { Chessboard as ReactChessboard } from "react-chessboard";
import type { Piece, Square } from "react-chessboard/dist/chessboard/types";
import { MOVE_ANIMATION_MS, useChess } from "@/context/chess-context";

const ACCENT = "226, 185, 111"; // the app's gold, as rgb parts for alpha use
const DANGER = "224, 82, 82"; // the red used for the king in check

/* Painted with backgroundImage and boxShadow rather than `background`, so the
   square keeps the light/dark colour underneath the hint. */
const QUIET_MOVE = {
  backgroundImage: `radial-gradient(circle, rgba(${ACCENT}, 0.65) 18%, transparent 19%)`,
};

// The ring is the area *outside* the circle, so a wider transparent centre
// leaves a thinner band hugging the piece.
const CAPTURE_MOVE = {
  backgroundImage: `radial-gradient(circle, transparent 66%, rgba(${ACCENT}, 0.6) 67%)`,
};

const SELECTED = {
  boxShadow: `inset 0 0 0 3px rgba(${ACCENT}, 0.9)`,
};

const IN_CHECK = {
  backgroundImage: `radial-gradient(circle, rgba(${DANGER}, 0.95) 14%, rgba(${DANGER}, 0.5) 44%, transparent 73%)`,
};

type SquareStyles = Record<string, React.CSSProperties>;

// Stable identity for the common case, so nothing re-renders while idle.
const EMPTY_STYLES: SquareStyles = {};

export function Chessboard() {
  const { chessPosition, displayPosition, isReviewing, game, onPieceDrop, canPlay, isComputerMoveLoading } =
    useChess();

  const [selected, setSelected] = useState<Square | null>(null);

  const clearSelection = () => setSelected(null);

  // A take-back, a redo or the engine replying can move the selected piece out
  // from under the highlight.
  useEffect(() => {
    setSelected(null);
  }, [chessPosition]);

  const isOwnPiece = (square: Square) => game.get(square)?.color === "w";

  /* Destination hints for the selected piece, plus the square itself.
     Memoised so an unrelated re-render (the chat streaming, say) does not hand
     react-chessboard a fresh object and restyle all 64 squares. */
  const squareStyles = useMemo((): SquareStyles => {
    /* Marks the king under attack, so a player left with nothing but king moves
       can see why the rest of the board refuses to budge. Skipped while
       scrubbing history: `game` holds the live position, not the one on screen. */
    const checkedKing =
      !isReviewing && game.isCheck()
        ? game.findPiece({ type: "k", color: game.turn() })[0]
        : undefined;

    if (!selected && !checkedKing) return EMPTY_STYLES;

    const styles: SquareStyles = {};

    if (checkedKing) styles[checkedKing] = IN_CHECK;

    if (selected) {
      // Merged, so selecting the checked king keeps both the glow and the ring.
      styles[selected] = { ...styles[selected], ...SELECTED };

      for (const move of game.moves({ square: selected, verbose: true })) {
        // `captured` rather than a piece lookup, so en passant reads as a capture.
        styles[move.to] = move.captured ? CAPTURE_MOVE : QUIET_MOVE;
      }
    }

    return styles;
    // `game` is mutable, so the position is what actually changes the moves.
  }, [selected, chessPosition, game, isReviewing]);

  const select = (square: Square) => {
    // Nothing to offer for a piece that cannot move.
    if (game.moves({ square, verbose: true }).length === 0) {
      clearSelection();
      return;
    }
    setSelected(square);
  };

  const handleSquareClick = (square: Square) => {
    if (!canPlay) return;

    if (selected === square) {
      clearSelection();
      return;
    }

    if (selected && onPieceDrop(selected, square)) {
      clearSelection();
      return;
    }

    // Either nothing was selected, or that square was not a legal destination —
    // so treat the click as picking up a different piece.
    if (isOwnPiece(square)) {
      select(square);
    } else {
      clearSelection();
    }
  };

  const handleDrop = (from: Square, to: Square) => {
    clearSelection();
    return onPieceDrop(from, to);
  };

  return (
    <div className="relative h-full w-full">
      <ReactChessboard
        position={displayPosition}
        animationDuration={MOVE_ANIMATION_MS}
        onPieceDrop={handleDrop}
        onSquareClick={handleSquareClick}
        /* No onPieceDragEnd counterpart: react-dnd fires it *after* the
           click that follows a press-and-release, so clearing there wiped the
           selection a click had just made. A finished move clears via
           handleDrop, and a change of mind clears on the next click. */
        onPieceDragBegin={(_piece: Piece, square: Square) => {
          if (canPlay) select(square);
        }}
        isDraggablePiece={({ piece }: { piece: Piece }) => canPlay && piece[0] === "w"}
        customSquareStyles={squareStyles}
        customBoardStyle={{
          borderRadius: "10px",
          boxShadow: "0 18px 40px rgba(0, 0, 0, 0.55)",
        }}
        customLightSquareStyle={{ backgroundColor: "#a8b5c7" }}
        customDarkSquareStyle={{ backgroundColor: "#46536b" }}
      />
      {isComputerMoveLoading && (
        <div className="absolute inset-0 cursor-not-allowed rounded-[10px]" />
      )}
      {isReviewing && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[10px] ring-2 ring-[#e2b96f]/45 ring-inset"
        />
      )}
    </div>
  );
}
