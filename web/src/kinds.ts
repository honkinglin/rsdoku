import { type Difficulty, Game, Rules } from "../wasm/rsdoku_wasm.js";
import type { Kind } from "./puzzle-text";

const RULES: Record<Kind, Rules> = { classic: Rules.Classic, diagonal: Rules.Diagonal, mini: Rules.Mini };
const KINDS: Record<Rules, Kind> = {
  [Rules.Classic]: "classic",
  [Rules.Diagonal]: "diagonal",
  [Rules.Mini]: "mini",
};

export const kindOf = (game: Game): Kind => KINDS[game.rules()];

/** A puzzle that nobody has seen yet, most likely. */
export function newGame(kind: Kind, level: Difficulty): Game {
  const [seed = 0n] = crypto.getRandomValues(new BigUint64Array(1));
  return Game.generateWith(RULES[kind], seed, level);
}
