import { useEffect, useRef, useState } from "react";
import { fetchAnalysis } from "@/api/analysis";
import type { MoveAnalysis } from "@/types";

const RETRY_DELAY_MS = 1500;
const MAX_ATTEMPTS = 6;

/**
 * Analysis is cached per ply on the server, so straight after a take-back the
 * tail can still describe moves that are no longer played. The worker prunes
 * it on the next pass; trimming here means the UI is right immediately rather
 * than a second or two later.
 */
function matchingPrefix(analysis: MoveAnalysis[], moves: string[]): MoveAnalysis[] {
  const limit = Math.min(analysis.length, moves.length);
  let i = 0;
  while (i < limit && analysis[i].move === moves[i]) i++;
  return i === analysis.length ? analysis : analysis.slice(0, i);
}

/**
 * Polls the cached engine analysis for a game.
 *
 * Analysis is produced by a Celery worker after each move, so it lags the board
 * by a second or two. This retries until the analysis has caught up with the
 * moves played, then stops — there is nothing to poll for once it has.
 *
 * `moves` is the game history in UCI, matching what the analysis is keyed on.
 */
export function useAnalysis(gameId: string, moves: string[]) {
  const [analysis, setAnalysis] = useState<MoveAnalysis[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Arrays are rebuilt every render; the moves themselves are what changed.
  const signature = moves.join(" ");

  useEffect(() => {
    if (!gameId) {
      setAnalysis([]);
      return;
    }

    const currentMoves = signature ? signature.split(" ") : [];

    let cancelled = false;
    let attempts = 0;

    const poll = async () => {
      if (cancelled) return;
      attempts += 1;

      try {
        const fetched = await fetchAnalysis(gameId);
        if (cancelled) return;

        const usable = matchingPrefix(fetched, currentMoves);
        setAnalysis(usable);

        // Still behind the board — the worker has not caught up yet.
        if (usable.length < currentMoves.length && attempts < MAX_ATTEMPTS) {
          timerRef.current = setTimeout(poll, RETRY_DELAY_MS);
        }
      } catch {
        // Analysis is a nice-to-have; a failure should never break the game.
        if (!cancelled && attempts < MAX_ATTEMPTS) {
          timerRef.current = setTimeout(poll, RETRY_DELAY_MS);
        }
      }
    };

    timerRef.current = setTimeout(poll, RETRY_DELAY_MS);

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [gameId, signature]);

  return analysis;
}

export interface AnalysisSummary {
  analysed: number;
  good: number;
  inaccuracies: number;
  mistakes: number;
  blunders: number;
  accuracy: number | null;
}

/** Summarises one side's moves. The player is white, so its plies are even. */
export function summariseAnalysis(
  analysis: MoveAnalysis[],
  side: "w" | "b" = "w",
): AnalysisSummary {
  const offset = side === "w" ? 0 : 1;
  const mine = analysis.filter((_, index) => index % 2 === offset);

  const count = (kind: MoveAnalysis["classification"]) =>
    mine.filter((entry) => entry.classification === kind).length;

  const good = count("good");

  return {
    analysed: mine.length,
    good,
    inaccuracies: count("inaccuracy"),
    mistakes: count("mistake"),
    blunders: count("blunder"),
    accuracy: mine.length ? Math.round((good / mine.length) * 100) : null,
  };
}
