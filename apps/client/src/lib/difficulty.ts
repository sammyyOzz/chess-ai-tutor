import { Difficulty } from "@/types";

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;

export const DEFAULT_DIFFICULTY: Difficulty = "intermediate";

export const DIFFICULTY_INFO: Record<Difficulty, { label: string; description: string }> = {
  beginner: { label: "Beginner", description: "Makes mistakes you can punish" },
  intermediate: { label: "Intermediate", description: "Solid, but not perfect" },
  advanced: { label: "Advanced", description: "Full-strength engine" },
};

/* Difficulty lives in localStorage rather than on the game row, because adding
   a column needs a migration and there are none in the repo yet. Worst case a
   player on a different browser gets the default back. */
const storageKey = (gameId: string) => `difficulty:${gameId}`;

function isDifficulty(value: string | null): value is Difficulty {
  return !!value && (DIFFICULTIES as readonly string[]).includes(value);
}

export function readDifficulty(gameId: string): Difficulty {
  if (!gameId) return DEFAULT_DIFFICULTY;
  try {
    const stored = localStorage.getItem(storageKey(gameId));
    return isDifficulty(stored) ? stored : DEFAULT_DIFFICULTY;
  } catch {
    return DEFAULT_DIFFICULTY;
  }
}

export function writeDifficulty(gameId: string, difficulty: Difficulty): void {
  if (!gameId) return;
  try {
    localStorage.setItem(storageKey(gameId), difficulty);
  } catch {
    // Storage disabled — the default is a fine fallback.
  }
}
