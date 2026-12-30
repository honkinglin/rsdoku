// Cells move only in answer to the player, and only if the system allows it.

const still = matchMedia("(prefers-reduced-motion: reduce)");

/** How far apart two cells are, for waves that spread from one of them. */
function distance(a: number, b: number): number {
  return Math.abs(Math.floor(a / 9) - Math.floor(b / 9)) + Math.abs((a % 9) - (b % 9));
}

const digitOf = (cell: HTMLElement | undefined) => cell?.querySelector<HTMLElement>(".digit");

/** A digit that was just filled in. */
export function pop(cell: HTMLElement | undefined) {
  if (still.matches) return;
  digitOf(cell)?.animate([{ transform: "scale(0.6)", opacity: 0.3 }, { transform: "none" }], {
    duration: 140,
    easing: "ease-out",
  });
}

/** Says no: a clue cannot be changed, or an answer is wrong. */
export function shake(cell: HTMLElement | undefined) {
  if (still.matches) return;
  const at = (x: number) => ({ transform: `translateX(${x}%)` });
  digitOf(cell)?.animate([at(0), at(-10), at(8), at(-5), at(0)], { duration: 220 });
  cell?.animate([{ backgroundColor: "var(--wrong-soft)", offset: 0.2 }], { duration: 450 });
}

/** Color runs through finished rows, columns and boxes, or the whole board.
    Returns how long it takes, in milliseconds. */
export function sweep(cells: HTMLElement[], indices: number[], from: number): number {
  if (still.matches || indices.length === 0) return 0;
  const step = 40;
  const duration = 420;
  for (const index of indices) {
    cells[index]?.animate([{ backgroundColor: "var(--sweep)", offset: 0.3 }], {
      duration,
      delay: distance(index, from) * step,
      easing: "ease-out",
    });
  }
  return duration + step * Math.max(...indices.map((index) => distance(index, from)));
}
