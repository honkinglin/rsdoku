import { type HintStep, Technique } from "../wasm/rsdoku_wasm.js";
import { pick } from "./language";
import { NAMES } from "./lesson-names";
import { boxOf, diagonalsAt, isOnBoard, type Kind } from "./puzzle-text";

/** The digits in a bit set, where bit `d - 1` stands for digit `d`. */
export function digitsIn(bits: number): number[] {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => bits & (1 << (digit - 1)));
}

/** The cells of a unit, numbered as in `HintStep.units`. */
export function unitContains(unit: number, cell: number, kind: Kind): boolean {
  if (!isOnBoard(cell, kind)) return false;
  return (
    unit === Math.floor(cell / 9) ||
    unit === 9 + (cell % 9) ||
    unit === 18 + boxOf(cell, kind) ||
    diagonalsAt(cell).includes(unit - 27)
  );
}

/** The units that a cell is in. */
export function unitsAt(cell: number, kind: Kind): number[] {
  const units = Array.from({ length: kind === "diagonal" ? 29 : 27 }, (_, unit) => unit);
  return units.filter((unit) => unitContains(unit, cell, kind));
}

export function nameCell(cell: number): string {
  const row = Math.floor(cell / 9) + 1;
  const col = (cell % 9) + 1;
  return pick(`第${row}行第${col}列`, `row ${row}, column ${col}`);
}

export function nameUnit(unit: number | undefined): string {
  if (unit === undefined) return "";
  if (unit === 27) return pick("左上到右下的对角线", "the diagonal from the top left");
  if (unit === 28) return pick("右上到左下的对角线", "the diagonal from the top right");
  const kind = Math.floor(unit / 9);
  const number = (unit % 9) + 1;
  return pick(
    `第${number}${["行", "列", "宫"][kind]}`,
    `${["row", "column", "box"][kind]} ${number}`,
  );
}

export function nameTechnique(technique: Technique): string {
  return pick(...NAMES[Technique[technique] as keyof typeof Technique]);
}

/** The digits of a pattern that it does not rule out as a bit set, and the one
    it does. */
function splitDigits(step: HintStep): [pair: number, shared: string] {
  const removed = step.removed.reduce((all, bits) => all | bits, 0);
  return [step.digits & ~removed, digitsIn(removed).join("")];
}

/** What to mark on the board before a step is explained: where to look, but not
    what is there. */
export function firstLook({ technique, units, cells }: HintStep): { units: number[]; cells: number[] } {
  switch (technique) {
    case Technique.HiddenSingle:
    case Technique.LockedCandidates:
    case Technique.NakedPair:
    case Technique.NakedTriple:
    case Technique.HiddenPair:
    case Technique.HiddenTriple:
      return { units: [...units.slice(0, 1)], cells: [] };
    case Technique.XWing:
    case Technique.Skyscraper:
      return { units: [...units.slice(0, 2)], cells: [] };
    case Technique.Swordfish:
      return { units: [...units.slice(0, 3)], cells: [] };
    default:
      return { units: [], cells: [...cells.slice(0, 1)] };
  }
}

/** Says where to look for a step, and leaves finding it to the player. */
export function nudge(step: HintStep, kind: Kind): string {
  const [first, second, third] = Array.from(step.units, nameUnit);
  const cell = nameCell(step.cells[0] ?? 0);
  const digit = digitsIn(step.digits)[0];
  const text = ((): string => {
    switch (step.technique) {
      case Technique.HiddenSingle:
        return pick(
          `${first}里，有个数字只剩一个位置。找找是哪个？`,
          `In ${first}, one digit has only one place left. Which one?`,
        );
      case Technique.NakedSingle:
        return pick(
          `${cell}只剩一个数字可以填。想想是哪个？`,
          `Only one digit still fits in ${cell}. Which one?`,
        );
      case Technique.LockedCandidates:
        return pick(
          `看看 ${digit} 在${first}里还能填哪儿。这几格有什么共同点？`,
          `See where ${digit} can still go in ${first}. What do those cells have in common?`,
        );
      case Technique.NakedPair:
        return pick(
          `${first}里，有两格都只能填同样的两个数字。找找看。`,
          `In ${first}, two cells can only hold the same two digits. Can you find them?`,
        );
      case Technique.NakedTriple:
        return pick(
          `${first}里，有三格正好被三个数字占满。找找看。`,
          `In ${first}, three cells use up three digits. Can you find them?`,
        );
      case Technique.HiddenPair:
        return pick(
          `${first}里，有两个数字只能填在同样的两格。找找看。`,
          `In ${first}, two digits can only go in the same two cells. Can you find them?`,
        );
      case Technique.HiddenTriple:
        return pick(
          `${first}里，有三个数字只能填在同样的三格。找找看。`,
          `In ${first}, three digits can only go in the same three cells. Can you find them?`,
        );
      case Technique.XWing:
      case Technique.Skyscraper:
        return pick(
          `看看 ${digit} 在${first}和${second}里还能填哪儿。`,
          `See where ${digit} can still go in ${first} and ${second}.`,
        );
      case Technique.Swordfish:
        return pick(
          `看看 ${digit} 在${first}、${second}和${third}里还能填哪儿。`,
          `See where ${digit} can still go in ${first}, ${second} and ${third}.`,
        );
      case Technique.XyWing:
      case Technique.XyzWing:
        return pick(
          `从${cell}开始，看看和它同行、同列或同宫的格子里，哪些只剩两个候选。`,
          `Start from ${cell}. Which cells that share a row, column or box with it have just two candidates?`,
        );
      case Technique.UniqueRectangle:
        return pick(
          `从${cell}开始，找四个能连成长方形的格子，其中三格只剩同样的两个数字。`,
          `Start from ${cell}. Find four cells that form a rectangle, where three can only be the same two digits.`,
        );
      case Technique.SimpleColoring:
        return pick(
          `从${cell}开始，看看 ${digit} 在哪些行、列、宫里只剩两个位置，把它们连起来。`,
          `Start from ${cell}. Find rows, columns and boxes where ${digit} has just two places, and link them up.`,
        );
      case Technique.XyChain:
        return pick(
          `从${cell}开始，沿着只剩两个候选的格子，一格接一格连下去。`,
          `Start from ${cell} and go from one cell with two candidates to the next.`,
        );
    }
  })();
  return nameUnits(text, kind);
}

/** Explains a step. `isFirst` is false if earlier steps ruled something out. */
export function explain(step: HintStep, isFirst: boolean, kind: Kind): string {
  const text = pick(explainInChinese, explainInEnglish)(step, isFirst);
  return nameUnits(text, kind);
}

/** Adds the diagonals to where a text lists the kinds of units, if they count. */
export function nameUnits(text: string, kind: Kind): string {
  if (kind !== "diagonal") return text;
  return text
    .replaceAll("同行、同列或同宫", "同行、同列、同宫或同对角线")
    .replaceAll("某一行、列或宫里", "某一行、列、宫或对角线里")
    .replaceAll("row, column or box", "row, column, box or diagonal")
    .replaceAll("In the diagonal", "On the diagonal")
    .replaceAll("in the diagonal", "on the diagonal");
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
  const end = nameCell(step.cells.at(-1) ?? 0);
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
    case Technique.XyzWing:
      return `The cell in ${cell} is ${list("or")}. Whichever it is, that cell, ${cellB} or ${cellC} is ${shared}. That rules out ${shared} in every cell that shares a row, column or box with each of the three.`;
    case Technique.UniqueRectangle:
      return `Three corners of a rectangle, ${cell}, ${cellB} and ${cellC}, can only be ${list("or")}. If ${cellD} were ${list("or")} too, the digits could swap places and the puzzle would have two solutions. So it is neither.`;
    case Technique.SimpleColoring:
      return `Along the line, each two neighbors are the only places for ${digit} in a row, column or box. So blue and purple take turns: all cells of one color are ${digit}, and none of the other. The ends, ${cell} and ${end}, differ in color, so one of them is ${digit}. That rules out ${digit} in every cell that shares a row, column or box with both ends.`;
    case Technique.XyChain:
      return `Each cell on the line has two candidates. If ${cell} is not ${shared}, each one settles the next, up to ${end}, which is then ${shared}. So one of the two ends is ${shared}. That rules out ${shared} in every cell that shares a row, column or box with both ends.`;
  }
}

function explainInChinese(step: HintStep, isFirst: boolean): string {
  const [first, second, third, fourth, fifth, sixth] = Array.from(step.units, nameUnit);
  const digits = digitsIn(step.digits).join("、");
  const count = step.cells.length === 2 ? "两" : "三";
  const [cell = "", cellB, cellC, cellD] = Array.from(step.cells, nameCell);
  const end = nameCell(step.cells.at(-1) ?? 0);
  const either = digitsIn(step.digits).join(" 或 ");
  const listed = either.replace(" 或 ", "、");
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
    case Technique.XyzWing:
      return `${cell}只能是 ${listed}。不管是哪个，它和${cellB}、${cellC}这三格里总有一格是 ${shared}。凡是和这三格都同行、同列或同宫的格子，不能是 ${shared}。`;
    case Technique.UniqueRectangle:
      return `${cell}、${cellB}和${cellC}都只能是 ${either}，和${cellD}正好是长方形的四个角。如果${cellD}也是 ${either}，这两个数字在四格里就能互换，题目会有两个解。所以它不能是 ${either}。`;
    case Technique.SimpleColoring:
      return `线上相邻的两格，都是 ${digits} 在某一行、列或宫里仅有的两个位置。所以蓝色和紫色当中，一种全是 ${digits}，另一种全不是。两头的${cell}和${end}颜色不同，总有一格是 ${digits}。凡是和两头都同行、同列或同宫的格子，不能是 ${digits}。`;
    case Technique.XyChain:
      return `线上每格都只剩两个候选。如果${cell}不是 ${shared}，后面的就一格接一格定下来，最后${end}是 ${shared}。所以两头总有一格是 ${shared}。凡是和两头都同行、同列或同宫的格子，不能是 ${shared}。`;
  }
}
