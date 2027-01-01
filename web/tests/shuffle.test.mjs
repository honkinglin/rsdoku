import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { shufflePuzzle } from "../src/shuffle.ts";
import { Game, Technique, initSync } from "../wasm/rsdoku_wasm.js";

initSync({ module: readFileSync(new URL("../wasm/rsdoku_wasm_bg.wasm", import.meta.url)) });
const examples = JSON.parse(readFileSync(new URL("../src/examples.json", import.meta.url)));

/** Repeatable, so that a failure can be looked into. */
function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

const inUnit = (unit, cell) => {
  const [row, col] = [Math.floor(cell / 9), cell % 9];
  return unit === row || unit === 9 + col || unit === 18 + Math.floor(row / 3) * 3 + Math.floor(col / 3);
};

for (const [name, puzzle] of Object.entries(examples)) {
  test(`shuffled ${name} examples still practice it`, () => {
    const random = randomFrom(7);
    const seen = new Set();
    for (let i = 0; i < 100; i += 1) {
      const shuffled = shufflePuzzle(puzzle, random);
      seen.add(shuffled);
      const game = Game.fromPuzzle(shuffled);
      const [step] = game.hint();
      assert.equal(step.technique, Technique[name], shuffled);
      if (name === "NakedPair") {
        // The question names only the unit, so it must hold no other pair.
        game.fillNotes();
        const notes = game.notes();
        const pairs = [...notes.keys()].filter((cell) => {
          const same = (other) => other !== cell && inUnit(step.units[0], other) && notes[other] === notes[cell];
          const count = notes[cell].toString(2).replaceAll("0", "").length;
          return count === 2 && inUnit(step.units[0], cell) && [...notes.keys()].some(same);
        });
        assert.deepEqual(pairs, [...step.cells].sort((a, b) => a - b), shuffled);
      }
      game.free();
    }
    assert.ok(seen.size > 95);
  });
}

test("a shuffled diagonal example still needs a diagonal", () => {
  const example = readFileSync(new URL("../src/boards.ts", import.meta.url), "utf8").match(/"(X[.\d]{81})"/)[1];
  const random = randomFrom(7);
  const seen = new Set();
  for (let i = 0; i < 200; i += 1) {
    const shuffled = shufflePuzzle(example, random);
    seen.add(shuffled);
    const [step] = Game.fromPuzzle(shuffled).hint();
    assert.equal(step.technique, Technique.HiddenSingle, shuffled);
    assert.ok(step.units[0] >= 27, shuffled);
  }
  assert.ok(seen.size > 150);
});

test("a shuffled 6×6 example is still solved in a box", () => {
  const example = readFileSync(new URL("../src/boards.ts", import.meta.url), "utf8").match(/"(M[.\d]{36})"/)[1];
  const random = randomFrom(11);
  const seen = new Set();
  for (let i = 0; i < 200; i += 1) {
    const shuffled = shufflePuzzle(example, random);
    assert.match(shuffled, /^M[.1-6]{36}$/);
    seen.add(shuffled);
    const [step] = Game.fromPuzzle(shuffled).hint();
    assert.equal(step.technique, Technique.HiddenSingle, shuffled);
    assert.ok(step.units[0] >= 18 && step.units[0] < 24, shuffled);
  }
  assert.ok(seen.size > 150);
});
