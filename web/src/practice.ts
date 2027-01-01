import { Game, type HintStep, Technique } from "../wasm/rsdoku_wasm.js";
import { buildGrid, drawChain, followArrow, hintNotes, isAlternate, makeInteractive, noteElement, setDigit, setKind } from "./grid";
import { digitsIn, explain, nameCell, nameUnit, nameUnits, unitContains, unitsAt } from "./hint";
import { pick } from "./language";
import { pop, shake, sweep } from "./motion";
import { type Kind, sizeOf, splitPuzzle } from "./puzzle-text";
import { shufflePuzzle } from "./shuffle";

interface Exercise {
  /** The 81 cells. */
  puzzle: string;
  kind: Kind;
  question: string;
  /** What to shade, numbered as in `HintStep.units`. */
  units: number[];
  /** Cells that are pointed out from the start. */
  marked: number[];
  /** The candidates to show in an empty cell. */
  notes: (index: number) => number[];
  /** The cells to find or, with a digit, the one to fill in. */
  cells: number[];
  digit?: number;
  /** Asks for the digit rather than for cells. */
  asksDigit: boolean;
  explanation: string;
  step?: HintStep;
}

const ALL = Array.from({ length: 81 }, (_, index) => index);

/** A board with a question to answer, and as many more as the reader wants. */
export function buildPractice(
  example: string,
  technique: Technique | null,
  onDone: () => void,
): HTMLElement {
  const section = document.createElement("section");
  section.className = "practice";
  const title = document.createElement("h2");
  title.textContent = pick("练一练", "Your turn");
  const question = document.createElement("p");
  question.className = "question";
  const grid = document.createElement("div");
  grid.setAttribute("aria-label", pick("练习棋盘", "Practice board"));
  const cells = buildGrid(grid);
  const keys = document.createElement("div");
  keys.className = "answer-keys";
  const reply = document.createElement("p");
  reply.className = "reply";
  reply.setAttribute("role", "status");
  const actions = document.createElement("div");
  actions.className = "practice-actions";
  const reveal = button(pick("看答案", "Show answer"), () => finish(false));
  const another = button(pick("换一题", "Another one"), start);
  actions.append(reveal, another);
  section.append(title, question, grid, keys, reply, actions);

  let exercise: Exercise;
  let found = new Set<number>();
  let focused = 0;
  let isOver = false;

  makeInteractive(grid, cells, choose);
  grid.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const next = followArrow(event.key, focused, exercise.kind);
    if (next !== undefined) {
      focus(next);
      cells[next]?.focus();
    } else if (event.key === "Enter" || event.key === " ") choose(focused);
    else if (/^[1-9]$/.test(event.key) && exercise.asksDigit) answer(Number(event.key));
    else return;
    event.preventDefault();
  });
  for (let digit = 1; digit <= 9; digit += 1) {
    keys.append(button(String(digit), () => answer(digit)));
  }

  function start() {
    exercise = makeExercise(shufflePuzzle(example), technique);
    found = new Set();
    isOver = false;
    question.textContent = nameUnits(exercise.question, exercise.kind);
    say("");
    focus(exercise.asksDigit ? (exercise.cells[0] ?? 0) : 0);
    draw();
  }

  function focus(index: number) {
    focused = index;
    cells.forEach((cell, other) => {
      cell.tabIndex = other === index ? 0 : -1;
    });
  }

  function say(text: string, kind = "") {
    reply.textContent = text;
    reply.dataset.kind = kind;
  }

  function choose(index: number) {
    focus(index);
    if (isOver || exercise.asksDigit || found.has(index)) return;
    if (!exercise.cells.includes(index)) {
      say(whyNot(exercise, index), "wrong");
      shake(cells[index]);
      return;
    }
    found.add(index);
    const left = exercise.cells.length - found.size;
    if (left === 0) {
      finish(true);
      return;
    }
    say(pick(`对，还有 ${left} 格`, left === 1 ? "Yes. One more." : `Yes. ${left} more.`), "right");
    draw();
  }

  function answer(digit: number) {
    if (isOver) return;
    if (digit === exercise.digit) {
      finish(true);
      return;
    }
    const [cell = 0] = exercise.cells;
    say(whyNotDigit(exercise, cell, digit), "wrong");
    shake(cells[cell]);
  }

  /** Shows the answer, which the reader found or asked for. */
  function finish(isRight: boolean) {
    isOver = true;
    draw();
    say(pick(isRight ? "答对了！" : "答案：", isRight ? "Correct! " : "Answer: ") + exercise.explanation, isRight ? "right" : "");
    if (!isRight) return;
    if (exercise.digit) pop(cells[exercise.cells[0] ?? 0]);
    sweep(cells, exercise.cells, exercise.cells[0] ?? 0);
    onDone();
  }

  function draw() {
    const { puzzle, kind, units, marked, notes, digit, step, asksDigit } = exercise;
    keys.hidden = !asksDigit;
    reveal.hidden = isOver;
    another.classList.toggle("primary", isOver);
    another.textContent = isOver ? pick("再练一题", "Another one") : pick("换一题", "Another one");
    keys.querySelectorAll("button").forEach((key, index) => {
      key.disabled = isOver;
      key.hidden = index >= sizeOf(kind);
    });
    setKind(grid, kind);
    drawChain(grid, step);
    cells.forEach((cell, index) => {
      const given = Number(puzzle[index]) || 0;
      const isAnswer = exercise.cells.includes(index) && (isOver || found.has(index));
      cell.classList.toggle("given", given !== 0);
      cell.classList.toggle("unit", units.some((unit) => unitContains(unit, index, kind)));
      cell.classList.toggle("pattern", !isAnswer && marked.includes(index));
      cell.classList.toggle("right", isAnswer);
      cell.classList.toggle("alternate", !!step && isAlternate(step, index));
      let content = String(given || pick("空", "empty"));
      if (given) setDigit(cell, given);
      else if (isOver && digit && exercise.cells.includes(index)) {
        setDigit(cell, digit);
        content = String(digit);
      } else if (isOver && step?.removed.some(Boolean)) cell.replaceChildren(...hintNotes(step, index));
      else {
        const marks = notes(index);
        cell.replaceChildren(...marks.map((mark) => noteElement(mark)));
        if (marks.length > 0) content = pick("候选 ", "candidates ") + marks.join(" ");
      }
      const state = isAnswer ? pick("，答对", ", correct") : "";
      cell.setAttribute("aria-label", nameCell(index) + pick("，", ", ") + content + state);
    });
  }

  start();
  return section;
}

function button(label: string, action: () => void): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.addEventListener("click", action);
  return element;
}

function makeExercise(puzzle: string, technique: Technique | null): Exercise {
  return technique === null ? makeRulesExercise(puzzle) : makeTechniqueExercise(puzzle, technique);
}

/** A solved board with one digit missing. */
function makeRulesExercise(solved: string): Exercise {
  const cell = Math.floor(Math.random() * 81);
  const digit = Number(solved[cell]);
  const row = Math.floor(cell / 9);
  return {
    puzzle: `${solved.slice(0, cell)}.${solved.slice(cell + 1)}`,
    kind: "classic",
    question: pick(
      `${nameUnit(row)}只差一个数字，应该填几？`,
      `One digit is missing in ${nameUnit(row)}. Which one?`,
    ),
    units: [row],
    marked: [cell],
    notes: () => [],
    cells: [cell],
    digit,
    asksDigit: true,
    explanation: pick(
      `${nameUnit(row)}里其他八个数字都有了，只缺 ${digit}。`,
      `The other eight digits are in ${nameUnit(row)}, so only ${digit} is missing.`,
    ),
  };
}

function makeTechniqueExercise(puzzle: string, technique: Technique): Exercise {
  const game = Game.fromPuzzle(puzzle);
  const step = game.hint()[0];
  game.fillNotes();
  const candidates = game.notes();
  game.free();
  if (!step) throw new Error("nothing to practice in this puzzle");

  const allNotes = (index: number) => digitsIn(candidates[index] ?? 0);
  const notesInQuestion = (index: number) => digitsIn((candidates[index] ?? 0) & step.digits);
  const [first, second, third] = Array.from(step.units, nameUnit);
  const digits = digitsIn(step.digits);
  const [digit = 0] = digits;
  const pattern = Array.from(step.cells);
  const removed = ALL.filter((index) => step.removed[index]);
  const shared = digitsIn(step.removed.reduce((all, bits) => all | bits, 0)).join("");
  const { kind, cells } = splitPuzzle(puzzle);
  const base = {
    puzzle: cells,
    kind,
    step,
    asksDigit: false,
    explanation: explain(step, true, kind),
    units: Array.from(step.units),
    marked: [] as number[],
    notes: allNotes,
    cells: pattern,
  };

  switch (technique) {
    case Technique.HiddenSingle:
      return {
        ...base,
        notes: () => [],
        digit,
        question: pick(
          `${first}里，${digit} 只能填在哪一格？点出来。`,
          `Where in ${first} can ${digit} go? Tap the cell.`,
        ),
      };
    case Technique.NakedSingle: {
      const [cell = 0] = pattern;
      return {
        ...base,
        notes: () => [],
        units: unitsAt(cell, kind),
        marked: pattern,
        digit,
        asksDigit: true,
        question: pick("蓝色的格子只能填一个数字，是几？", "Only one digit fits in the blue cell. Which one?"),
      };
    }
    case Technique.LockedCandidates:
      return {
        ...base,
        notes: notesInQuestion,
        marked: pattern,
        cells: removed,
        question: pick(
          `${first}的 ${digit} 只能在蓝色的格子里。${second}里哪些格子因此不能是 ${digit}？全部点出来。`,
          `In ${first}, ${digit} must be in a blue cell. Which cells of ${second} can no longer be ${digit}? Tap them all.`,
        ),
      };
    case Technique.NakedPair:
      return {
        ...base,
        question: pick(
          `${first}里藏着一组显性数对：有两格只剩同样的两个候选。点出这两格。`,
          `There is a naked pair in ${first}: two cells with the same two candidates. Tap both.`,
        ),
      };
    case Technique.HiddenPair:
      return {
        ...base,
        question: pick(
          `${first}里，${digits.join(" 和 ")} 只能填在哪两格？点出来。`,
          `Which two cells of ${first} are the only places for ${digits.join(" and ")}? Tap both.`,
        ),
      };
    case Technique.XWing:
      return {
        ...base,
        notes: notesInQuestion,
        units: base.units.slice(0, 2),
        question: pick(
          `图里只标了 ${digit} 的候选。它在${first}和${second}形成了 X-Wing，点出四个角。`,
          `Only the candidates for ${digit} are shown. They form an X-wing in ${first} and ${second}. Tap its four corners.`,
        ),
      };
    case Technique.Skyscraper:
      return {
        ...base,
        notes: notesInQuestion,
        marked: pattern,
        cells: removed,
        question: pick(
          `蓝色的四格是 ${digit} 的摩天楼，底部在${third}。哪些格子因此不能是 ${digit}？全部点出来。`,
          `The blue cells are a skyscraper for ${digit}, with its base in ${third}. Which cells can no longer be ${digit}? Tap them all.`,
        ),
      };
    case Technique.XyWing:
      return {
        ...base,
        marked: pattern,
        cells: removed,
        question: pick(
          `蓝色的三格组成 XY-Wing。哪些格子因此不能是 ${shared}？全部点出来。`,
          `The blue cells form an XY-wing. Which cells can no longer be ${shared}? Tap them all.`,
        ),
      };
    case Technique.XyzWing:
      return {
        ...base,
        marked: pattern,
        cells: removed,
        question: pick(
          `蓝色的三格组成 XYZ-Wing。哪些格子因此不能是 ${shared}？全部点出来。`,
          `The blue cells form an XYZ-wing. Which cells can no longer be ${shared}? Tap them all.`,
        ),
      };
    case Technique.UniqueRectangle:
      return {
        ...base,
        units: [],
        marked: pattern.slice(0, 3),
        cells: removed,
        question: pick(
          `蓝色的三格都只剩 ${digits.join(" 和 ")}。它们和哪一格组成唯一矩形？点出来。`,
          `The blue cells can only be ${digits.join(" or ")}. Which cell completes the unique rectangle? Tap it.`,
        ),
      };
    case Technique.SimpleColoring:
      return {
        ...base,
        notes: notesInQuestion,
        marked: pattern,
        cells: removed,
        question: pick(
          `图里只标了 ${digit} 的候选，线上的格子蓝紫交替，两头总有一格是 ${digit}。哪些格子因此不能是 ${digit}？全部点出来。`,
          `Only the candidates for ${digit} are shown. Blue and purple take turns along the line, so one of its ends is ${digit}. Which cells can no longer be ${digit}? Tap them all.`,
        ),
      };
    case Technique.XyChain:
      return {
        ...base,
        marked: pattern,
        cells: removed,
        question: pick(
          `沿着线推一推：两头总有一格是 ${shared}。哪些格子因此不能是 ${shared}？全部点出来。`,
          `Follow the line: one of its ends must be ${shared}. Which cells can no longer be ${shared}? Tap them all.`,
        ),
      };
    default:
      return {
        ...base,
        notes: notesInQuestion,
        marked: pattern,
        cells: removed,
        question: pick(
          `蓝色的格子是 ${digit} 的剑鱼，分布在三行和三列。哪些格子因此不能是 ${digit}？全部点出来。`,
          `The blue cells are a swordfish for ${digit}, across three rows and three columns. Which cells can no longer be ${digit}? Tap them all.`,
        ),
      };
  }
}

/** The unit that already has a digit, if any. */
function clash({ puzzle, kind }: Exercise, cell: number, digit: number): number | undefined {
  return unitsAt(cell, kind).find((unit) =>
    ALL.some((index) => unitContains(unit, index, kind) && puzzle[index] === String(digit)),
  );
}

function whyNotDigit(exercise: Exercise, cell: number, digit: number): string {
  const unit = clash(exercise, cell, digit);
  if (unit === undefined) return pick("再想想", "Not quite. Try again.");
  return nameUnits(
    pick(`${nameUnit(unit)}已经有 ${digit} 了`, `There is already ${digit === 8 ? "an" : "a"} ${digit} in ${nameUnit(unit)}.`),
    exercise.kind,
  );
}

function whyNot(exercise: Exercise, index: number): string {
  const { puzzle, kind, units, digit, marked } = exercise;
  if (puzzle[index] !== ".") {
    return pick("这一格已经有数字了，找一个空格", "This cell already has a digit. Look for an empty one.");
  }
  if (marked.includes(index)) {
    return pick("有颜色的格子是依据，找受它们影响的格子", "The colored cells are the reason. Look for cells they affect.");
  }
  if (digit !== undefined && !units.some((unit) => unitContains(unit, index, kind))) {
    return nameUnits(pick(`这一格不在${nameUnit(units[0])}里`, `This cell is not in ${nameUnit(units[0])}.`), kind);
  }
  if (digit !== undefined) return whyNotDigit(exercise, index, digit);
  return pick("不是这一格，对照例子再看看", "Not this cell. Compare it with the example.");
}
