import { type HintStep, Technique } from "../wasm/rsdoku_wasm.js";

const NAMES: Record<Technique, string> = {
  [Technique.HiddenSingle]: "唯一位置",
  [Technique.NakedSingle]: "唯一数字",
  [Technique.LockedCandidates]: "区块排除",
  [Technique.NakedPair]: "显性数对",
  [Technique.HiddenPair]: "隐性数对",
  [Technique.NakedTriple]: "显性三数组",
  [Technique.HiddenTriple]: "隐性三数组",
  [Technique.XWing]: "X-Wing",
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
  return `第${Math.floor(cell / 9) + 1}行第${(cell % 9) + 1}列`;
}

function nameUnit(unit: number | undefined): string {
  if (unit === undefined) return "";
  return `第${(unit % 9) + 1}${["行", "列", "宫"][Math.floor(unit / 9)]}`;
}

export function nameTechnique(step: HintStep): string {
  return NAMES[step.technique];
}

/** Explains a step. `isFirst` is false if earlier steps ruled something out. */
export function explain(step: HintStep, isFirst: boolean): string {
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
