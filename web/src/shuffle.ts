import { joinPuzzle, type Kind, sizeOf, splitPuzzle } from "./puzzle-text.ts";

/** Shuffles the numbers of all lines, keeping those of a box together. */
function shuffleLines(random: () => number, boxes = 3, inBox = 3): number[] {
  const upTo = (count: number) => Array.from({ length: count }, (_, index) => index);
  return shuffled(upTo(boxes), random).flatMap((box) => shuffled(upTo(inBox), random).map((line) => box * inBox + line));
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

/** Where the rows and columns of a puzzle may go. */
function shuffleBoard(kind: Kind, random: () => number): [rows: number[], cols: number[]] {
  if (kind === "mini") return [shuffleLines(random, 3, 2), shuffleLines(random, 2, 3)];
  if (kind === "classic") return [shuffleLines(random), shuffleLines(random)];
  const rows = shuffleMirrored(random);
  return [rows, random() < 0.5 ? rows : [...rows].reverse()];
}

/** Rearranges a puzzle so that it looks different but is solved in the same
    way: rows, columns and digits trade places, and the board may be flipped. If
    the diagonals count, their cells stay on them. */
export function shufflePuzzle(puzzle: string, random: () => number = Math.random): string {
  const { kind, cells } = splitPuzzle(puzzle);
  const [rows, cols] = shuffleBoard(kind, random);
  const digits = shuffled([..."123456789"].slice(0, sizeOf(kind)), random);
  // The boxes of a small board are wider than high.
  const flip = kind !== "mini" && random() < 0.5;
  const moved = Array.from({ length: 81 }, (_, index) => {
    const row = rows[Math.floor(index / 9)] ?? 8;
    const col = cols[index % 9] ?? 8;
    const digit = cells[flip ? col * 9 + row : row * 9 + col] ?? ".";
    return Number(digit) ? digits[Number(digit) - 1] : digit;
  }).join("");
  return joinPuzzle(kind, moved);
}
