// Puzzles as text of 81 digits, with 0 for empty cells.

/** Reads a puzzle that was copied from elsewhere, or a link to one. Returns
    undefined if it is something else. */
export function readPuzzle(text: string): string | undefined {
  const cells = text
    .replace(/^.*#puzzle=/s, "")
    // Lines that some programs draw between the boxes.
    .replace(/[\s|+-]/g, "")
    .replace(/[._*]/g, "0");
  return /^\d{81}$/.test(cells) ? cells : undefined;
}

function sharesUnit(a: number, b: number): boolean {
  const [rowA, colA, rowB, colB] = [Math.floor(a / 9), a % 9, Math.floor(b / 9), b % 9];
  const sameBox =
    Math.floor(rowA / 3) === Math.floor(rowB / 3) && Math.floor(colA / 3) === Math.floor(colB / 3);
  return rowA === rowB || colA === colB || sameBox;
}

/** The cells whose digit is repeated in their row, column or box. */
export function findRepeats(puzzle: string): Set<number> {
  const digits = [...puzzle];
  const isRepeated = (digit: string, index: number) =>
    digit !== "0" &&
    digits.some((other, place) => other === digit && place !== index && sharesUnit(index, place));
  return new Set(digits.flatMap((digit, index) => (isRepeated(digit, index) ? [index] : [])));
}

/** The empty cell with the fewest digits left to choose from, or -1. */
export function easiestCell(digits: ArrayLike<number>): number {
  let best = -1;
  let fewest = 10;
  for (let cell = 0; cell < 81; cell++) {
    if (digits[cell] !== 0) continue;
    const used = new Set(Array.from(digits).filter((digit, other) => digit && sharesUnit(cell, other)));
    if (9 - used.size < fewest) {
      fewest = 9 - used.size;
      best = cell;
    }
  }
  return best;
}
