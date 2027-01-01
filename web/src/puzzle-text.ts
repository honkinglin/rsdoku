// Puzzles as text of 81 digits, with 0 for empty cells. After an X, the two long
// diagonals count too. After an M, there are 36 digits for a board of 6×6.

/** The ways to play. The board of a mini one is the top left of a larger one, so
    that its cells have the same numbers. */
export type Kind = "classic" | "diagonal" | "mini";

const MARKS: Record<Kind, string> = { classic: "", diagonal: "X", mini: "M" };

/** How many rows, columns and digits there are. */
export const sizeOf = (kind: Kind) => (kind === "mini" ? 6 : 9);

/** Whether the board has a cell, numbered from 0 to 80. */
export const isOnBoard = (cell: number, kind: Kind) => cell % 9 < sizeOf(kind) && Math.floor(cell / 9) < sizeOf(kind);

/** Reads a puzzle that was copied from elsewhere, or a link to one. Returns
    undefined if it is something else. */
export function readPuzzle(text: string): string | undefined {
  const cells = text
    .replace(/^.*#puzzle=/s, "")
    // Lines that some programs draw between the boxes.
    .replace(/[\s|+-]/g, "")
    .replace(/[._*]/g, "0");
  // Nothing else has as few cells.
  if (/^[0-6]{36}$/.test(cells)) return `M${cells}`;
  return /^(X?\d{81}|M[0-6]{36})$/.test(cells) ? cells : undefined;
}

/** The parts of a puzzle: how it is played, and 81 cells. Those that a smaller
    board does not have are empty. */
export function splitPuzzle(puzzle: string): { kind: Kind; cells: string } {
  const kind = puzzle.startsWith("X") ? "diagonal" : puzzle.startsWith("M") ? "mini" : "classic";
  const cells = puzzle.slice(MARKS[kind].length);
  if (kind !== "mini") return { kind, cells };
  const empty = cells.includes(".") ? "." : "0";
  const rows = Array.from({ length: 9 }, (_, row) => cells.slice(row * 6, row * 6 + 6).padEnd(9, empty));
  return { kind, cells: rows.join("") };
}

/** The opposite of `splitPuzzle`. */
export function joinPuzzle(kind: Kind, cells: string): string {
  return MARKS[kind] + [...cells].filter((_, cell) => isOnBoard(cell, kind)).join("");
}

/** The box of a cell, left to right, then top to bottom. */
export function boxOf(cell: number, kind: Kind): number {
  const [row, col] = [Math.floor(cell / 9), cell % 9];
  return kind === "mini" ? Math.floor(row / 2) * 2 + Math.floor(col / 3) : Math.floor(row / 3) * 3 + Math.floor(col / 3);
}

/** The long diagonals that a cell is on: 0 from the top left, 1 from the top
    right. */
export function diagonalsAt(cell: number): number[] {
  const [row, col] = [Math.floor(cell / 9), cell % 9];
  return [...(row === col ? [0] : []), ...(row + col === 8 ? [1] : [])];
}

function sharesUnit(a: number, b: number, kind: Kind): boolean {
  return (
    Math.floor(a / 9) === Math.floor(b / 9) ||
    a % 9 === b % 9 ||
    boxOf(a, kind) === boxOf(b, kind) ||
    (kind === "diagonal" && diagonalsAt(a).some((diagonal) => diagonalsAt(b).includes(diagonal)))
  );
}

/** The cells whose digit is repeated in their row, column, box or, if they
    count, diagonal. */
export function findRepeats(puzzle: string): Set<number> {
  const { kind, cells } = splitPuzzle(puzzle);
  const digits = [...cells];
  const isRepeated = (digit: string, index: number) =>
    digit !== "0" && digits.some((other, place) => other === digit && place !== index && sharesUnit(index, place, kind));
  return new Set(digits.flatMap((digit, index) => (isRepeated(digit, index) ? [index] : [])));
}

/** The empty cell with the fewest digits left to choose from, or -1. */
export function easiestCell(digits: ArrayLike<number>, kind: Kind = "classic"): number {
  let best = -1;
  let most = -1;
  for (let cell = 0; cell < 81; cell++) {
    if (digits[cell] !== 0 || !isOnBoard(cell, kind)) continue;
    const used = new Set(Array.from(digits).filter((digit, other) => digit && sharesUnit(cell, other, kind)));
    if (used.size > most) {
      most = used.size;
      best = cell;
    }
  }
  return best;
}
