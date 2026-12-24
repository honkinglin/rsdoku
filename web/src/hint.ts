import { type HintStep, Technique } from "../wasm/rsdoku_wasm.js";
import { pick } from "./language";

const NAMES: Record<Technique, [chinese: string, english: string]> = {
  [Technique.HiddenSingle]: ["唯一位置", "Hidden single"],
  [Technique.NakedSingle]: ["唯一数字", "Naked single"],
  [Technique.LockedCandidates]: ["区块排除", "Locked candidates"],
  [Technique.NakedPair]: ["显性数对", "Naked pair"],
  [Technique.HiddenPair]: ["隐性数对", "Hidden pair"],
  [Technique.NakedTriple]: ["显性三数组", "Naked triple"],
  [Technique.HiddenTriple]: ["隐性三数组", "Hidden triple"],
  [Technique.XWing]: ["X-Wing", "X-wing"],
};

/** The digits in a bit set, where bit `d - 1` stands for digit `d`. */
export function digitsIn(bits: number): number[] {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => bits & (1 << (digit - 1)));
}

/** The cells of a unit, numbered as in `HintStep.units`. */
export function unitContains(unit: number, cell: number): boolean {
  const row = Math.floor(cell / 9);
  const col = cell % 9;
  const box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
  return unit === row || unit === 9 + col || unit === 18 + box;
}

export function nameCell(cell: number): string {
  const row = Math.floor(cell / 9) + 1;
  const col = (cell % 9) + 1;
  return pick(`第${row}行第${col}列`, `row ${row}, column ${col}`);
}

function nameUnit(unit: number | undefined): string {
  if (unit === undefined) return "";
  const kind = Math.floor(unit / 9);
  const number = (unit % 9) + 1;
  return pick(
    `第${number}${["行", "列", "宫"][kind]}`,
    `${["row", "column", "box"][kind]} ${number}`,
  );
}

export function nameTechnique(step: HintStep): string {
  return pick(...NAMES[step.technique]);
}

/** Explains a step. `isFirst` is false if earlier steps ruled something out. */
export function explain(step: HintStep, isFirst: boolean): string {
  return pick(explainInChinese, explainInEnglish)(step, isFirst);
}

function explainInEnglish(step: HintStep, isFirst: boolean): string {
  const [first, second, third, fourth] = Array.from(step.units, nameUnit);
  const list = (word: string) => {
    const digits = digitsIn(step.digits).map(String);
    const last = digits.pop() ?? "";
    return digits.length > 0 ? `${digits.join(", ")} ${word} ${last}` : last;
  };
  const digit = list("and");
  const count = step.cells.length === 2 ? "two" : "three";
  const cell = nameCell(step.cells[0] ?? 0);

  switch (step.technique) {
    case Technique.HiddenSingle:
      return `In ${first}, ${digit} can only go in ${cell}.`;
    case Technique.NakedSingle:
      return isFirst
        ? `Only ${digit} fits in ${cell}. The other digits are already in its row, column or box.`
        : `Only ${digit} is left for ${cell}. The other digits are in its row, column or box, or were just ruled out.`;
    case Technique.LockedCandidates:
      return `In ${first}, ${digit} can only go where it crosses ${second}, so ${digit} is ruled out in the rest of ${second}.`;
    case Technique.NakedPair:
    case Technique.NakedTriple:
      return `In ${first}, these ${count} cells can only hold ${digit}, which they use up. The rest of ${first} cannot be ${list("or")}.`;
    case Technique.HiddenPair:
    case Technique.HiddenTriple:
      return `In ${first}, ${digit} can only go in these ${count} cells, so the cells cannot hold anything else.`;
    case Technique.XWing:
      return `In ${first} and ${second}, ${digit} can only go in ${third} or ${fourth}. They must take one each, so ${digit} is ruled out in the rest of ${third} and ${fourth}.`;
  }
}

function explainInChinese(step: HintStep, isFirst: boolean): string {
  const [first, second, third, fourth] = Array.from(step.units, nameUnit);
  const digits = digitsIn(step.digits).join("、");
  const count = step.cells.length === 2 ? "两" : "三";
  const cell = nameCell(step.cells[0] ?? 0);

  switch (step.technique) {
    case Technique.HiddenSingle:
      return `${first}里，${digits} 只能填在${cell}。`;
    case Technique.NakedSingle:
      return isFirst
        ? `${cell}只能填 ${digits}，其他数字在同行、同列或同宫里都有了。`
        : `${cell}只剩 ${digits} 可以填，其他数字要么已经出现，要么刚被排除。`;
    case Technique.LockedCandidates:
      return `${first}的 ${digits} 只能填在它和${second}相交的格子里，所以${second}的其他格子不能是 ${digits}。`;
    case Technique.NakedPair:
    case Technique.NakedTriple:
      return `${first}里，这${count}格只能填 ${digits}，正好占满，所以${first}的其他格子不能是 ${digits}。`;
    case Technique.HiddenPair:
    case Technique.HiddenTriple:
      return `${first}里，${digits} 只能填在这${count}格，所以这${count}格不能填别的数字。`;
    case Technique.XWing:
      return `${digits} 在${first}和${second}都只能填在${third}或${fourth}，两处必定各占一个，所以${third}和${fourth}的其他格子不能是 ${digits}。`;
  }
}
