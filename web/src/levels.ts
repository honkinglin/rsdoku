import { Difficulty } from "../wasm/rsdoku_wasm.js";
import type { Bilingual } from "./lesson-names";
import type { Kind } from "./puzzle-text";
import { type Category, LEVEL_NAMES } from "./stats";

export const LEVELS: Record<Difficulty, [chinese: string, english: string]> = {
  [Difficulty.Easy]: ["简单", "Easy"],
  [Difficulty.Normal]: ["普通", "Normal"],
  [Difficulty.Hard]: ["困难", "Hard"],
  [Difficulty.Expert]: ["专家", "Expert"],
  [Difficulty.Master]: ["大师", "Master"],
};
export const LEVEL_ORDER = [
  Difficulty.Easy,
  Difficulty.Normal,
  Difficulty.Hard,
  Difficulty.Expert,
  Difficulty.Master,
];

/** What a game counts as in the statistics. */
export function categoryOf(level: Difficulty, kind: Kind): Category {
  const name = LEVEL_NAMES[level] ?? "easy";
  return kind === "classic" ? name : `${kind}-${name}`;
}

/** Such as "Hard" or "Diagonal, hard". */
export function nameLevel(level: Difficulty, kind: Kind): Bilingual {
  const [chinese, english] = LEVELS[level];
  if (kind === "diagonal") return [`对角线，${chinese}`, `Diagonal, ${english.toLowerCase()}`];
  if (kind === "mini") return [`6×6，${chinese}`, `6×6, ${english.toLowerCase()}`];
  return [chinese, english];
}
