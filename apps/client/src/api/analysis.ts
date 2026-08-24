import type { MoveAnalysis } from "@/types";
import { apiFetch } from "@/api/http";

/** Queues a background pass over the game so far. Fire-and-forget: the result
 *  is read back later by fetchAnalysis, so nothing waits on this. */
export function analyzeMove(gameId: string, gameHistory: string[]) {
  apiFetch(`/analyze/${gameId}`, {
    method: "POST",
    body: JSON.stringify({ game_history: gameHistory }),
  }).catch((error) => {
    console.error("Analysis request failed:", error);
  });
}

/** Reads whatever the background worker has classified so far. Entry `i`
 *  describes ply `i` of the game. */
export async function fetchAnalysis(gameId: string): Promise<MoveAnalysis[]> {
  const response = await apiFetch(`/analyze/${gameId}`);

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }

  const data = await response.json();
  return data.analysis ?? [];
}
