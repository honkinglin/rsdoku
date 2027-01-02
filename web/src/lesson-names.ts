import type { Technique } from "../wasm/rsdoku_wasm.js";

export type Bilingual = [chinese: string, english: string];

/** What the techniques are called. */
export const NAMES: Record<keyof typeof Technique, Bilingual> = {
  HiddenSingle: ["唯一位置", "Hidden single"],
  NakedSingle: ["唯一数字", "Naked single"],
  LockedCandidates: ["区块排除", "Locked candidates"],
  NakedPair: ["显性数对", "Naked pair"],
  HiddenPair: ["隐性数对", "Hidden pair"],
  NakedTriple: ["显性三数组", "Naked triple"],
  HiddenTriple: ["隐性三数组", "Hidden triple"],
  XWing: ["X-Wing", "X-wing"],
  Skyscraper: ["摩天楼", "Skyscraper"],
  XyWing: ["XY-Wing", "XY-wing"],
  Swordfish: ["剑鱼", "Swordfish"],
  XyzWing: ["XYZ-Wing", "XYZ-wing"],
  UniqueRectangle: ["唯一矩形", "Unique rectangle"],
  SimpleColoring: ["染色法", "Simple coloring"],
  XyChain: ["XY 链", "XY-chain"],
};

const NAMES_IN_ORDER = Object.keys(NAMES) as (keyof typeof Technique)[];

export const TECHNIQUE_COUNT = NAMES_IN_ORDER.length;

/** The name of a lesson in its address, such as "x-wing". */
export function slug(name: string): string {
  return name.replace(/(?<!^)[A-Z]/g, "-$&").toLowerCase();
}

/** The lesson that covers a technique. Triples are in the lessons on pairs. */
export function lessonFor(technique: Technique): string {
  return slug(NAMES_IN_ORDER[technique] ?? "").replace("triple", "pair");
}

/** The techniques with a lesson, which can be practiced in a whole game. */
export type SkillName = Exclude<keyof typeof Technique, "NakedTriple" | "HiddenTriple">;
export const SKILLS = NAMES_IN_ORDER.filter((name): name is SkillName => !name.endsWith("Triple"));

/** The numbers of the techniques that the lesson on a skill covers. */
export function techniquesOf(skill: SkillName): Technique[] {
  return NAMES_IN_ORDER.map((_, technique) => technique as Technique).filter(
    (technique) => lessonFor(technique) === slug(skill),
  );
}
