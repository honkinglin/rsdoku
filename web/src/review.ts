import { Game, type HintStep, type Technique } from "../wasm/rsdoku_wasm.js";

export interface Review {
  /** How often each technique is used, easiest first. */
  used: [technique: Technique, times: number][];
  /** The first step that takes the hardest one. */
  hardest: { technique: Technique; /** Digits filled in before it. */ filled: number; index: number };
}

/** Goes through a puzzle the way the hints explain it. Returns null if they
    cannot explain all of it. */
export function review(puzzle: string): Review | null {
  const game = Game.fromPuzzle(puzzle);
  const times = new Map<Technique, number>();
  // Explanations start over after each digit, so they can repeat a step.
  const seen = new Set<string>();
  let hardest: Review["hardest"] | undefined;
  for (let filled = 0; !game.isSolved(); filled++) {
    const steps = game.hint();
    const last = steps.at(-1);
    if (!last) {
      game.free();
      return null;
    }
    steps.forEach((step, index) => {
      const { technique } = step;
      const name = describe(step);
      if (seen.has(name)) return;
      seen.add(name);
      times.set(technique, (times.get(technique) ?? 0) + 1);
      if (!hardest || technique > hardest.technique) hardest = { technique, filled, index };
    });
    game.place(last.cells[0] ?? 0, Math.log2(last.digits) + 1);
  }
  game.free();
  return hardest ? { used: [...times].sort(([a], [b]) => a - b), hardest } : null;
}

function describe({ technique, cells, digits }: HintStep): string {
  return [technique, digits, ...cells].join();
}
