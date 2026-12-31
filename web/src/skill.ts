import { Difficulty, Game, Technique } from "../wasm/rsdoku_wasm.js";
import type { SkillName } from "./lesson-names";
import { shufflePuzzle } from "./shuffle";
import type { Session } from "./storage";

/** A new puzzle that cannot be solved without a technique, and needs nothing
    harder. Most of them are too rare to generate while the player waits, so
    those are made from a list. */
export async function skillPuzzle(name: SkillName): Promise<Session> {
  const start = (game: Game): Session => ({ slot: "skill", game, seconds: 0 });
  if (name === "HiddenSingle" || name === "NakedSingle") {
    const [seed = 0n] = crypto.getRandomValues(new BigUint64Array(1));
    const level = name === "HiddenSingle" ? Difficulty.Easy : Difficulty.Normal;
    return start(Game.generate(seed, level));
  }
  const { default: puzzles } = await import("./practice-puzzles.json");
  const list = puzzles[name];
  for (;;) {
    const puzzle = list[Math.floor(Math.random() * list.length)] ?? "";
    const game = Game.fromPuzzle(shufflePuzzle(puzzle));
    // Moving things around changes the order of the steps, and in theory that
    // could change which ones are needed.
    if (game.hardestTechnique() === Technique[name]) return start(game);
    game.free();
  }
}
