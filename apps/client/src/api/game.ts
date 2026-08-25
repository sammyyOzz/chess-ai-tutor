import { apiFetch, errorMessage } from "@/api/http";
import type { ComputerMoveRequest, ComputerMoveResponse, Difficulty, SavedGame } from "@/types";

export async function createGame(difficulty: Difficulty): Promise<{ id: string }> {
  const res = await apiFetch("/games", {
    method: "POST",
    body: JSON.stringify({ difficulty }),
  });
  if (!res.ok) {
    throw new Error("Failed to create game");
  }
  const data = await res.json();
  return { id: data.id };
}

export async function fetchGame(gameId: string): Promise<{ game: SavedGame }> {
  const res = await apiFetch(`/games/${gameId}`);
  if (!res.ok) {
    throw new Error("Failed to load game");
  }
  return { game: await res.json() };
}

export async function listGames(): Promise<{ games: SavedGame[] }> {
  const res = await apiFetch("/games");
  if (!res.ok) {
    throw new Error("Failed to load games");
  }
  return { games: await res.json() };
}

export async function deleteGame(gameId: string): Promise<void> {
  const res = await apiFetch(`/games/${gameId}`, { method: "DELETE" });
  if (!res.ok) {
    throw new Error("Failed to delete game");
  }
}

export interface MovePayload {
  from_square: string;
  to_square: string;
  promotion?: string;
  fen_after: string;
}

/** Awaited form, used by saveMove below. The server validates every move
 *  against the position it already holds, so they must land in order. */
async function postMove(gameId: string, move: MovePayload): Promise<SavedGame> {
  const res = await apiFetch(`/games/${gameId}/moves`, {
    method: "POST",
    body: JSON.stringify(move),
    keepalive: true,
  });

  if (!res.ok) {
    throw new Error("Failed to save move");
  }

  return res.json();
}

export function saveMove(gameId: string, move: MovePayload) {
  postMove(gameId, move).catch((error) => {
    console.error("Failed to save move:", error);
  });
}

export async function undoMove(gameId: string): Promise<SavedGame> {
  const res = await apiFetch(`/games/${gameId}/undo`, { method: "POST" });
  if (!res.ok) {
    throw new Error("Failed to undo move");
  }
  return res.json();
}

export async function redoMove(gameId: string): Promise<SavedGame> {
  const res = await apiFetch(`/games/${gameId}/redo`, { method: "POST" });
  if (!res.ok) {
    throw new Error("Failed to redo move");
  }
  return res.json();
}

export async function endGame(
  gameId: string,
  status: "completed" | "abandoned",
): Promise<SavedGame> {
  const res = await apiFetch(`/games/${gameId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    throw new Error("Failed to update game");
  }
  return res.json();
}

export async function setGameDifficulty(
  gameId: string,
  difficulty: Difficulty,
): Promise<SavedGame> {
  const res = await apiFetch(`/games/${gameId}`, {
    method: "PATCH",
    body: JSON.stringify({ difficulty }),
  });
  if (!res.ok) {
    throw new Error("Failed to update difficulty");
  }
  return res.json();
}

/** Asks Stockfish for its reply. Not persistence like the rest of this file,
 *  but it is part of playing a game and the API serves it from the same
 *  router. */
export async function computerMove(
  computerMoveRequest: ComputerMoveRequest,
): Promise<ComputerMoveResponse> {
  const res = await apiFetch("/computer-move", {
    method: "POST",
    body: JSON.stringify(computerMoveRequest),
  });

  if (!res.ok) {
    throw new Error(await errorMessage(res, `API error: ${res.status}`));
  }

  return res.json();
}
