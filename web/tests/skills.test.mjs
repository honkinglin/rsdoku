import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import puzzles from "../src/practice-puzzles.json" with { type: "json" };
import { SKILLS } from "../src/lesson-names.ts";
import { review } from "../src/review.ts";
import { shufflePuzzle } from "../src/shuffle.ts";
import { Difficulty, Game, Technique, initSync } from "../wasm/rsdoku_wasm.js";

initSync({ module: readFileSync(new URL("../wasm/rsdoku_wasm_bg.wasm", import.meta.url)) });

test("every technique with a lesson has puzzles", () => {
  assert.deepEqual(["HiddenSingle", "NakedSingle", ...Object.keys(puzzles)], SKILLS);
});

for (const [name, list] of Object.entries(puzzles)) {
  test(`puzzles for ${name} take it and nothing harder, shuffled or not`, () => {
    assert.equal(new Set(list).size, 20);
    let kept = 0;
    for (const puzzle of list) {
      for (const text of [puzzle, ...Array.from({ length: 4 }, () => shufflePuzzle(puzzle))]) {
        const game = Game.fromPuzzle(text);
        if (game.hardestTechnique() === Technique[name]) kept += 1;
        else assert.notEqual(text, puzzle);
        game.free();
      }
    }
    // The website tries again if one does not.
    assert.ok(kept >= 95, `${kept} of 100`);
  });
}

test("a review names what a puzzle takes, and its hardest step", () => {
  for (const [name, list] of Object.entries(puzzles)) {
    for (const puzzle of list.slice(0, 5)) {
      const { used, hardest } = review(puzzle);
      assert.equal(hardest.technique, Technique[name]);
      assert.equal(used.at(-1)[0], Technique[name]);
      const singles = used.filter(([technique]) => technique <= Technique.NakedSingle);
      const empty = puzzle.split(".").length - 1;
      assert.equal(singles.reduce((sum, [, times]) => sum + times, 0), empty);
      // The way the solver goes there.
      const game = Game.fromPuzzle(puzzle);
      for (let i = 0; i < hardest.filled; i += 1) {
        const last = game.hint().at(-1);
        game.place(last.cells[0], Math.log2(last.digits) + 1);
      }
      assert.equal(game.hint()[hardest.index].technique, Technique[name]);
    }
  }
  const easy = Game.generate(1n, Difficulty.Easy);
  assert.deepEqual(review(easy.puzzle()).used, [[Technique.HiddenSingle, 41]]);
});

test("a puzzle that is too hard has no review", () => {
  assert.equal(review("800000000003600000070090200050007000000045700000100030001000068008500010090000400"), null);
});
