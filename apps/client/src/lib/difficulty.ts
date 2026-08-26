import { Difficulty } from "@/types";

// The ladder is named after the chess title each level plays roughly like, so
// the ordering reads as strength even to someone who has never seen a rating.
export const DIFFICULTIES = [
  "novice",
  "casual",
  "club",
  "candidate",
  "master",
  "grandmaster",
] as const;

export const DEFAULT_DIFFICULTY: Difficulty = "club";

export const DIFFICULTY_INFO: Record<Difficulty, { label: string; description: string }> = {
  novice: { label: "Novice", description: "Hangs pieces; a gentle start" },
  casual: { label: "Casual", description: "Plays sensibly, misses tactics" },
  club: { label: "Club Player", description: "Punishes obvious blunders" },
  candidate: { label: "Candidate Master", description: "Sharp tactics, few gifts" },
  master: { label: "Master", description: "Strong and consistent" },
  grandmaster: { label: "Grandmaster", description: "Full-strength engine" },
};
