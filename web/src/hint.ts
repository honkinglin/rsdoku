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
  [Technique.Skyscraper]: ["摩天楼", "Skyscraper"],
  [Technique.XyWing]: ["XY-Wing", "XY-wing"],
  [Technique.Swordfish]: ["剑鱼", "Swordfish"],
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

export function nameUnit(unit: number | undefined): string {
  if (unit === undefined) return "";
  const kind = Math.floor(unit / 9);
  const number = (unit % 9) + 1;
  return pick(
    `第${number}${["行", "列", "宫"][kind]}`,
    `${["row", "column", "box"][kind]} ${number}`,
  );
}

export function nameTechnique(technique: Technique): string {
  return pick(...NAMES[technique]);
}

/** For an XY-wing, the two digits of its first cell as a bit set, and the digit
    that the other two cells share. */
function splitDigits(step: HintStep): [pair: number, shared: string] {
  const removed = step.removed.reduce((all, bits) => all | bits, 0);
  return [step.digits & ~removed, digitsIn(removed).join("")];
}

/** Explains a step. `isFirst` is false if earlier steps ruled something out. */
export function explain(step: HintStep, isFirst: boolean): string {
  return pick(explainInChinese, explainInEnglish)(step, isFirst);
}

function explainInEnglish(step: HintStep, isFirst: boolean): string {
  const [first, second, third, fourth, fifth, sixth] = Array.from(step.units, nameUnit);
  const list = (word: string, bits = step.digits) => {
    const digits = digitsIn(bits).map(String);
    const last = digits.pop() ?? "";
    return digits.length > 0 ? `${digits.join(", ")} ${word} ${last}` : last;
  };
  const digit = list("and");
  const count = step.cells.length === 2 ? "two" : "three";
  const [cell = "", cellB, cellC, cellD] = Array.from(step.cells, nameCell);
  const [pair, shared] = splitDigits(step);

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
    case Technique.Skyscraper:
      return `In ${first} and ${second}, ${digit} has two places each, and one of each is in ${third}. Only one of those can be ${digit}, so ${cellC} or ${cellD} must be. That rules out ${digit} in every cell that shares a row, column or box with each of the two.`;
    case Technique.XyWing:
      return `The cell in ${cell} is ${list("or", pair)}. Either way, ${cellB} or ${cellC} is left with only ${shared}. That rules out ${shared} in every cell that shares a row, column or box with each of the two.`;
    case Technique.Swordfish:
      return `In ${first}, ${second} and ${third}, ${digit} can only go in ${fourth}, ${fifth} or ${sixth}. They must take one each, so ${digit} is ruled out in the rest of ${fourth}, ${fifth} and ${sixth}.`;
  }
}

function explainInChinese(step: HintStep, isFirst: boolean): string {
  const [first, second, third, fourth, fifth, sixth] = Array.from(step.units, nameUnit);
  const digits = digitsIn(step.digits).join("、");
  const count = step.cells.length === 2 ? "两" : "三";
  const [cell = "", cellB, cellC, cellD] = Array.from(step.cells, nameCell);
  const [pair, shared] = splitDigits(step);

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
    case Technique.Skyscraper:
      return `${digits} 在${first}和${second}都只剩两个位置，其中各有一个在${third}。${third}只能有一个 ${digits}，所以${cellC}和${cellD}至少有一格是 ${digits}。凡是和这两格都同行、同列或同宫的格子，不能是 ${digits}。`;
    case Technique.XyWing:
      return `${cell}只能是 ${digitsIn(pair).join(" 或 ")}。不管是哪个，${cellB}和${cellC}总有一格只剩 ${shared}。凡是和这两格都同行、同列或同宫的格子，不能是 ${shared}。`;
    case Technique.Swordfish:
      return `${digits} 在${first}、${second}和${third}都只能填在${fourth}、${fifth}或${sixth}，三处必定各占一个，所以${fourth}、${fifth}和${sixth}的其他格子不能是 ${digits}。`;
  }
}
