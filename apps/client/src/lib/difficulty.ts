import { Difficulty } from "@/types";

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;

export const DEFAULT_DIFFICULTY: Difficulty = "intermediate";

export const DIFFICULTY_INFO: Record<Difficulty, { label: string; description: string }> = {
  beginner: { label: "Beginner", description: "Makes mistakes you can punish" },
  intermediate: { label: "Intermediate", description: "Solid, but not perfect" },
  advanced: { label: "Advanced", description: "Full-strength engine" },
};
