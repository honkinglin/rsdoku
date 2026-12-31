import { Difficulty } from "../wasm/rsdoku_wasm.js";
import type { Category } from "./stats";

export const LEVELS: Record<Difficulty, [chinese: string, english: string]> = {
  [Difficulty.Easy]: ["简单", "Easy"],
  [Difficulty.Normal]: ["普通", "Normal"],
  [Difficulty.Hard]: ["困难", "Hard"],
  [Difficulty.Expert]: ["专家", "Expert"],
  [Difficulty.Master]: ["大师", "Master"],
};
export const CATEGORIES: Record<Difficulty, Category> = {
  [Difficulty.Easy]: "easy",
  [Difficulty.Normal]: "normal",
  [Difficulty.Hard]: "hard",
  [Difficulty.Expert]: "expert",
  [Difficulty.Master]: "master",
};
export const LEVEL_ORDER = [
  Difficulty.Easy,
  Difficulty.Normal,
  Difficulty.Hard,
  Difficulty.Expert,
  Difficulty.Master,
];
