// Checks the built WebAssembly module through its JavaScript interface.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import examples from "../src/examples.json" with { type: "json" };
import { Difficulty, Game, MoveResult, Rules, Technique, initSync } from "../wasm/rsdoku_wasm.js";

initSync({
  module: readFileSync(new URL("../wasm/rsdoku_wasm_bg.wasm", import.meta.url)),
});

const firstEmpty = (game) => game.digits().indexOf(0);

test("difficulties set the number of clues", () => {
  for (const [difficulty, clues] of [
    [Difficulty.Easy, 40],
    [Difficulty.Normal, 32],
    [Difficulty.Hard, 28],
    [Difficulty.Expert, 26],
    [Difficulty.Master, 25],
  ]) {
    const digits = Game.generate(1n, difficulty).digits();
    assert.equal(digits.length, 81);
    assert.equal(digits.filter(Boolean).length, clues);
  }
});

test("seeds use all 64 bits and are reproducible", () => {
  const save = (seed) => Game.generate(seed, Difficulty.Easy).save();
  assert.equal(save(2n ** 64n - 1n), save(2n ** 64n - 1n));
  assert.notEqual(save(1n), save(1n + 2n ** 32n));
});

test("moves report why they were rejected", () => {
  const game = Game.generate(1n, Difficulty.Easy);
  const empty = firstEmpty(game);
  const given = game.digits().findIndex(Boolean);
  assert.equal(game.isGiven(given), true);
  assert.equal(game.place(given, 1), MoveResult.GivenCell);
  assert.equal(game.place(empty, 1), MoveResult.Ok);
  assert.equal(game.toggleNote(empty, 2), MoveResult.FilledCell);
  assert.throws(() => game.place(81, 1));
  assert.throws(() => game.place(empty, 0));
});

test("notes, undo and saves survive a round trip", () => {
  const game = Game.generate(1n, Difficulty.Easy);
  const empty = firstEmpty(game);
  game.toggleNote(empty, 1);
  game.toggleNote(empty, 9);
  assert.equal(game.notes()[empty], 0b1_0000_0001);

  const loaded = Game.load(game.save());
  assert.equal(loaded.notes()[empty], 0b1_0000_0001);
  assert.equal(loaded.undo(), empty);
  assert.equal(loaded.notes()[empty], 1);
  assert.equal(loaded.canRedo(), true);
  assert.throws(() => Game.load("nonsense"));
});

test("following hints solves a hard puzzle", () => {
  const game = Game.generate(1n, Difficulty.Hard);
  let eliminations = 0;
  while (!game.isSolved()) {
    const steps = game.hint();
    const last = steps.pop();
    for (const step of steps) {
      assert.ok(step.technique > Technique.NakedSingle);
      assert.ok(step.removed.some(Boolean));
      eliminations += 1;
    }
    const digit = Math.log2(last.digits) + 1;
    assert.equal(game.place(last.cells[0], digit), MoveResult.Ok);
    assert.deepEqual([...game.mistakes()], []);
  }
  assert.ok(eliminations > 0);
  assert.equal(game.hint().length, 0);
});

test("mistakes are reported", () => {
  const game = Game.generate(1n, Difficulty.Easy);
  const [step] = game.hint();
  const cell = step.cells[0];
  const wrong = ((Math.log2(step.digits) + 1) % 9) + 1;
  game.place(cell, wrong);
  assert.deepEqual([...game.mistakes()], [cell]);
});

test("a puzzle can be passed on without its progress", () => {
  for (const difficulty of [Difficulty.Easy, Difficulty.Normal, Difficulty.Hard, Difficulty.Expert, Difficulty.Master]) {
    const game = Game.generate(1n, difficulty);
    game.place(firstEmpty(game), 1);
    assert.match(game.puzzle(), /^[0-9]{81}$/);

    const copy = Game.fromPuzzle(game.puzzle());
    assert.equal(copy.puzzle(), game.puzzle());
    assert.equal(copy.difficulty(), difficulty);
    assert.equal(copy.canUndo(), false);
  }
});

test("puzzles without exactly one solution are rejected", () => {
  for (const text of ["", "0".repeat(81), "55" + "0".repeat(79), "x".repeat(81)]) {
    assert.throws(() => Game.fromPuzzle(text));
  }
});

test("notes can all be filled in, and placing a digit tidies them", () => {
  const game = Game.generate(1n, Difficulty.Hard);
  game.fillNotes();
  const [step] = game.hint().slice(-1);
  const bit = step.digits;
  const count = () => [...game.notes()].filter((notes) => notes & bit).length;
  const before = count();
  assert.ok([...game.digits()].every((digit, cell) => (digit === 0) === game.notes()[cell] > 0));
  game.place(step.cells[0], Math.log2(bit) + 1);
  assert.ok(count() < before - 1);
  game.undo();
  assert.equal(count(), before);
});

test("every example in the guide starts with its technique", () => {
  for (const [name, puzzle] of Object.entries(examples)) {
    const [step] = Game.fromPuzzle(puzzle).hint();
    assert.equal(Technique[step.technique], name);
  }
});

test("puzzles keep their rules wherever they go", () => {
  const { Classic, Diagonal, Mini } = Rules;
  for (const [rules, format] of [[Classic, /^[0-9]{81}$/], [Diagonal, /^X[0-9]{81}$/], [Mini, /^M[0-6]{36}$/]]) {
    for (const difficulty of [Difficulty.Easy, Difficulty.Master]) {
      const game = Game.generateWith(rules, 1n, difficulty);
      assert.equal(game.rules(), rules);
      assert.match(game.puzzle(), format);
      assert.equal(game.difficulty(), difficulty);
      for (const copy of [Game.fromPuzzle(game.puzzle()), Game.load(game.save())]) {
        assert.equal(copy.rules(), rules);
        assert.equal(copy.puzzle(), game.puzzle());
      }
    }
  }
  assert.equal(Game.generateWith(Classic, 5n, Difficulty.Hard).puzzle(), Game.generate(5n, Difficulty.Hard).puzzle());
});

test("mistakes can be undone at once", () => {
  const game = Game.generate(4n, Difficulty.Easy);
  const solution = game.solution();
  const cells = [...game.digits()].flatMap((digit, cell) => (digit ? [] : [cell]));
  game.place(cells[0], (solution[cells[0]] % 9) + 1);
  game.place(cells[1], solution[cells[1]]);
  assert.equal(game.undoMistakes(), 2);
  assert.equal(game.undoMistakes(), 0);
  assert.equal(game.digits()[cells[1]], 0);
  assert.ok(game.canRedo() && !game.canUndo());
});

test("cells keep their numbers on a small board", () => {
  const game = Game.generateWith(Rules.Mini, 3n, Difficulty.Easy);
  const solution = [...game.solution()];
  assert.equal(solution.length, 81);
  solution.forEach((digit, cell) => assert.equal(digit > 0, cell % 9 < 6 && cell < 54));
  solution.forEach((digit, cell) => digit && !game.isGiven(cell) && game.place(cell, digit));
  assert.equal(game.isSolved(), true);
});

test("the solver counts, rates and solves puzzles", () => {
  const puzzle =
    "530070000600195000098000060800060003400803001700020006060000280000419005000080079";
  const game = Game.fromPuzzle(puzzle);
  assert.equal(Game.countSolutions(puzzle), 1);
  assert.equal(Game.countSolutions("0".repeat(81)), 2);
  assert.equal(Game.countSolutions(`55${"0".repeat(79)}`), 0);
  assert.throws(() => Game.countSolutions("123"));
  assert.match(game.solution().join(""), /^534678912\d{72}$/);
  assert.equal(game.hardestTechnique(), Technique.HiddenSingle);
  // Known as Arto Inkala's puzzle, far beyond the techniques here.
  const hard = "800000000003600000070090200050007000000045700000100030001000068008500010090000400";
  assert.equal(Game.fromPuzzle(hard).hardestTechnique(), undefined);
});
