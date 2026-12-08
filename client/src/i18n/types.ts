import type { StepLog } from "../game/lessons";

type Line = string | ((log: StepLog, names: string[]) => string);

/** One lesson step's words; the cards and checks stay in game/lessons.ts. */
export interface StepText {
  coach: string;
  goal?: string;
  caption?: string;
  success: Line;
  fail?: Line;
}

/**
 * The longer content of a language other than English, which is written
 * inline in game/lessons.ts and game/stats.ts. Anything missing falls back
 * to English.
 */
export interface Content {
  /** Achievement id → [name, description]. */
  achievements: Record<string, [string, string]>;
  /** Lesson id → title and one entry per step, in order. */
  lessons: Record<string, { title: string; steps: StepText[] }>;
}
