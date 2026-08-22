import { config } from "@/config";

const token = () => config.token;

const headers = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${token()}`,
});

export async function createGame() {
  const res = await fetch(`${config.apiBaseUrl}/games`, {
    method: "POST",
    headers: headers(),
  });
  const data = await res.json();
  return { id: data.id };
}

export async function fetchGame(gameId: string) {
  const res = await fetch(`${config.apiBaseUrl}/games/${gameId}`, {
    headers: headers(),
  });
  const data = await res.json();
  return { game: data };
}

export async function listGames() {
  const res = await fetch(`${config.apiBaseUrl}/games`, {
    headers: headers(),
  });
  const data = await res.json();
  return { games: data };
}

export async function deleteGame(gameId: string) {
  const res = await fetch(`${config.apiBaseUrl}/games/${gameId}`, {
    method: "DELETE",
    headers: headers(),
  });
  if (!res.ok) {
    throw new Error("Failed to delete game");
  }
}

export function saveMove(
  gameId: string,
  move: {
    from_square: string;
    to_square: string;
    promotion?: string;
    fen_after: string;
  },
) {
  fetch(`${config.apiBaseUrl}/games/${gameId}/moves`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(move),
    keepalive: true,
  });
  // return res.json();
}

export async function undoMove(gameId: string) {
  const res = await fetch(`${config.apiBaseUrl}/games/${gameId}/undo`, {
    method: "POST",
    headers: headers(),
  });
  return res.json();
}

export async function endGame(
  gameId: string,
  status: "completed" | "abandoned",
) {
  const res = await fetch(`${config.apiBaseUrl}/games/${gameId}`, {
    method: "PATCH",
    headers: headers(),
    body: JSON.stringify({ status }),
  });
  return res.json();
}
