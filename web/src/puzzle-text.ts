// Puzzles as text of 81 digits, with 0 for empty cells, after an X if the two
// long diagonals count too.

/** Reads a puzzle that was copied from elsewhere, or a link to one. Returns
    undefined if it is something else. */
export function readPuzzle(text: string): string | undefined {
  const cells = text
    .replace(/^.*#puzzle=/s, "")
    // Lines that some programs draw between the boxes.
    .replace(/[\s|+-]/g, "")
    .replace(/[._*]/g, "0");
  return /^X?\d{81}$/.test(cells) ? cells : undefined;
}

/** The parts of a puzzle: whether the diagonals count, and its 81 cells. */
export function splitPuzzle(puzzle: string): { isDiagonal: boolean; cells: string } {
  const isDiagonal = puzzle.startsWith("X");
  return { isDiagonal, cells: isDiagonal ? puzzle.slice(1) : puzzle };
}

/** The long diagonals that a cell is on: 0 from the top left, 1 from the top
    right. */
export function diagonalsAt(cell: number): number[] {
  const [row, col] = [Math.floor(cell / 9), cell % 9];
  return [...(row === col ? [0] : []), ...(row + col === 8 ? [1] : [])];
}

function sharesUnit(a: number, b: number, isDiagonal: boolean): boolean {
  const [rowA, colA, rowB, colB] = [Math.floor(a / 9), a % 9, Math.floor(b / 9), b % 9];
  const sameBox =
    Math.floor(rowA / 3) === Math.floor(rowB / 3) && Math.floor(colA / 3) === Math.floor(colB / 3);
  const sameDiagonal = isDiagonal && diagonalsAt(a).some((diagonal) => diagonalsAt(b).includes(diagonal));
  return rowA === rowB || colA === colB || sameBox || sameDiagonal;
}

/** The cells whose digit is repeated in their row, column, box or, if they
    count, diagonal. */
export function findRepeats(puzzle: string): Set<number> {
  const { isDiagonal, cells } = splitPuzzle(puzzle);
  const digits = [...cells];
  const isRepeated = (digit: string, index: number) =>
    digit !== "0" &&
    digits.some((other, place) => other === digit && place !== index && sharesUnit(index, place, isDiagonal));
  return new Set(digits.flatMap((digit, index) => (isRepeated(digit, index) ? [index] : [])));
}

/** The empty cell with the fewest digits left to choose from, or -1. */
export function easiestCell(digits: ArrayLike<number>, isDiagonal = false): number {
  let best = -1;
  let fewest = 10;
  for (let cell = 0; cell < 81; cell++) {
    if (digits[cell] !== 0) continue;
    const used = new Set(Array.from(digits).filter((digit, other) => digit && sharesUnit(cell, other, isDiagonal)));
    if (9 - used.size < fewest) {
      fewest = 9 - used.size;
      best = cell;
    }
  }
  return best;
}
