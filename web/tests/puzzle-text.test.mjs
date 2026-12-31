import assert from "node:assert/strict";
import { test } from "node:test";
import { easiestCell, findRepeats, readPuzzle } from "../src/puzzle-text.ts";

const PUZZLE = "530070000600195000098000060800060003400803001700020006060000280000419005000080079";

test("reads puzzles in the usual formats", () => {
  assert.equal(readPuzzle(PUZZLE), PUZZLE);
  assert.equal(readPuzzle(` ${PUZZLE.replaceAll("0", ".")}\n`), PUZZLE);
  assert.equal(readPuzzle(`https://rsdoku.vercel.app/#puzzle=${PUZZLE}`), PUZZLE);
  const lines = PUZZLE.match(/.{9}/g).map((row) => row.match(/.../g).join(" | "));
  lines.splice(3, 0, "----+-----+----");
  assert.equal(readPuzzle(lines.join("\r\n")), PUZZLE);
  for (const text of ["", "hello", PUZZLE.slice(1), `${PUZZLE}1`]) assert.equal(readPuzzle(text), undefined);
});

test("finds digits repeated in a row, column or box", () => {
  const put = (cells) => Array.from({ length: 81 }, (_, index) => cells[index] ?? 0).join("");
  assert.equal(findRepeats(PUZZLE).size, 0);
  assert.deepEqual(findRepeats(put({ 0: 5, 8: 5 })), new Set([0, 8]));
  assert.deepEqual(findRepeats(put({ 0: 5, 72: 5 })), new Set([0, 72]));
  assert.deepEqual(findRepeats(put({ 0: 5, 20: 5, 40: 5 })), new Set([0, 20]));
});

test("picks the cell with the fewest choices", () => {
  const digits = Array(81).fill(0);
  for (let col = 0; col < 7; col++) digits[col] = col + 1;
  assert.equal(easiestCell(digits), 7);
  assert.equal(easiestCell(Array(81).fill(1)), -1);
});
