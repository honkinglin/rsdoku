// Which techniques the player can use alone. Works without a browser or a
// build, for the tests.
import { SKILLS, type SkillName, TECHNIQUE_COUNT, techniquesOf } from "./lesson-names.ts";
import type { GameRecord } from "./records.ts";

/** Techniques as a bit set, where bit `t` stands for the one with that number. */
export type TechniqueSet = number;

export const isTechniqueSet = (value: unknown): value is TechniqueSet =>
  Number.isInteger(value) && (value as number) > 0 && (value as number) < 2 ** TECHNIQUE_COUNT;

/** So many games in a row without an explanation count as knowing it. */
export const ENOUGH = 3;

export interface Mastery {
  skill: SkillName;
  /** For the last games that took it, oldest first, whether the player did
      without an explanation. */
  recent: boolean[];
  state: "unseen" | "told" | "learning" | "known";
}

/** Judges every technique that has a lesson, from easy to hard. */
export function masteries(records: GameRecord[]): Mastery[] {
  return SKILLS.map((skill) => {
    const own = techniquesOf(skill).reduce((set, technique) => set | (1 << technique), 0);
    const recent = records
      .filter(({ used = 0 }) => used & own)
      .slice(-ENOUGH)
      .map(({ told = 0 }) => !(told & own));
    const state =
      recent.length === 0 ? "unseen" : recent.includes(false) ? "told" : recent.length < ENOUGH ? "learning" : "known";
    return { skill, recent, state };
  });
}

/** What to learn next: the easiest technique that took an explanation, or else
    the first one that is new. */
export function nextToLearn(all: Mastery[]): Mastery | undefined {
  return all.find(({ state }) => state === "told") ?? all.find(({ state }) => state === "unseen");
}
