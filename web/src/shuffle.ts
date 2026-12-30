/** Shuffles the numbers from 0 to 8, keeping lines of a box together. */
function shuffleLines(random: () => number): number[] {
  return shuffled([0, 1, 2], random).flatMap((band) =>
    shuffled([0, 1, 2], random).map((line) => band * 3 + line),
  );
}

function shuffled<T>(items: T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}

/** Rearranges a puzzle so that it looks different but is solved in the same
    way: rows, columns and digits trade places, and the board may be flipped. */
export function shufflePuzzle(puzzle: string, random: () => number = Math.random): string {
  const rows = shuffleLines(random);
  const cols = shuffleLines(random);
  const digits = shuffled([..."123456789"], random);
  const flip = random() < 0.5;
  return Array.from({ length: 81 }, (_, index) => {
    const row = rows[Math.floor(index / 9)] ?? 0;
    const col = cols[index % 9] ?? 0;
    const digit = puzzle[flip ? col * 9 + row : row * 9 + col] ?? ".";
    return digit === "." ? digit : digits[Number(digit) - 1];
  }).join("");
}
