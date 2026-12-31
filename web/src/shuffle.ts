import { splitPuzzle } from "./puzzle-text.ts";

/** Shuffles the numbers from 0 to 8, keeping lines of a box together. */
function shuffleLines(random: () => number): number[] {
  return shuffled([0, 1, 2], random).flatMap((band) =>
    shuffled([0, 1, 2], random).map((line) => band * 3 + line),
  );
}

/** The same for lines that are to stay on the diagonals: whatever happens to
    one line also happens to the one opposite. */
function shuffleMirrored(random: () => number): number[] {
  const first = shuffled(random() < 0.5 ? [0, 1, 2] : [8, 7, 6], random);
  const middle = random() < 0.5 ? [3, 4, 5] : [5, 4, 3];
  return [...first, ...middle, ...first.map((line) => 8 - line).reverse()];
}

function shuffled<T>(items: T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}

/** Rearranges a puzzle so that it looks different but is solved in the same
    way: rows, columns and digits trade places, and the board may be flipped. If
    the diagonals count, their cells stay on them. */
export function shufflePuzzle(puzzle: string, random: () => number = Math.random): string {
  const { isDiagonal, cells } = splitPuzzle(puzzle);
  const rows = isDiagonal ? shuffleMirrored(random) : shuffleLines(random);
  const cols = !isDiagonal ? shuffleLines(random) : random() < 0.5 ? rows : [...rows].reverse();
  const digits = shuffled([..."123456789"], random);
  const flip = random() < 0.5;
  const moved = Array.from({ length: 81 }, (_, index) => {
    const row = rows[Math.floor(index / 9)] ?? 0;
    const col = cols[index % 9] ?? 0;
    const digit = cells[flip ? col * 9 + row : row * 9 + col] ?? ".";
    return digit === "." ? digit : digits[Number(digit) - 1];
  }).join("");
  return isDiagonal ? `X${moved}` : moved;
}
