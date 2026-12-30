import { Game, type HintStep, Technique } from "../wasm/rsdoku_wasm.js";
import examples from "./examples.json";
import { buildGrid, hintNotes, setDigit } from "./grid";
import { digitsIn, explain, nameTechnique, unitContains } from "./hint";
import { pick } from "./language";
import { buildPractice } from "./practice";

type Bilingual = [chinese: string, english: string];
type TechniqueLesson = { example: keyof typeof examples; level: Bilingual; text: Bilingual };

export interface Lesson {
  /** Its name in the address bar. */
  id: string;
  title: () => string;
  group: Bilingual;
  fill: (words: HTMLElement, boards: HTMLElement, onDone: () => void) => void;
}

/** From easy to hard. */
const TECHNIQUES: TechniqueLesson[] = [
  {
    example: "HiddenSingle",
    level: ["简单题只用这一招", "All an easy puzzle takes"],
    text: [
      "盯住一个数字，看它在某一宫里还能填哪儿。同行、同列已经有这个数字的格子都不行，如果只剩一格，就是它。行和列也可以这样找。图里黄色的数字就是挡住别处的那些。",
      "Follow one digit and see where it can still go in a box. Cells with that digit in their row or column are out. If one cell is left, that is the place. Rows and columns work the same way. In the picture, the yellow digits rule out the other cells.",
    ],
  },
  {
    example: "NakedSingle",
    level: ["普通题会用到", "Used in normal puzzles"],
    text: [
      "换个角度，盯住一个空格，把同行、同列、同宫里出现过的数字都排除。只剩一个数字时，就填它。",
      "Now look at one empty cell and cross off every digit that is already in its row, column or box. If one digit is left, fill it in.",
    ],
  },
  {
    example: "LockedCandidates",
    level: ["困难题会用到", "Used in hard puzzles"],
    text: [
      "如果一个数字在某一行里只能填在同一个宫，那它一定在这几格当中，这个宫的其他格子就可以排除它。换成列，或者把宫和行、列反过来，也一样。",
      "If the only places for a digit in a row are all in the same box, it must be in one of them, so you can rule it out in the rest of that box. The same goes for columns, and the other way round, from a box to a row or column.",
    ],
  },
  {
    example: "NakedPair",
    level: ["困难题会用到", "Used in hard puzzles"],
    text: [
      "同一宫里有两格都只能填同样的两个数字，那这两个数字就被它们占了，其他格子都可以排除。行和列也一样。三格正好占满三个数字时叫显性三数组，道理相同。",
      "If two cells in a box can only hold the same two digits, those cells use the digits up, so you can rule them out in the rest of the box. Rows and columns work the same way. With three cells and three digits it is called a naked triple.",
    ],
  },
  {
    example: "HiddenPair",
    level: ["困难题会用到", "Used in hard puzzles"],
    text: [
      "反过来，如果有两个数字在一宫里都只能填在同样的两格，那这两格就留给它们，格子里的其他候选都可以排除。三个数字占三格时叫隐性三数组。",
      "The other way round: if two digits can only go in the same two cells of a box, those cells are taken, so you can rule out everything else in them. With three digits and three cells it is called a hidden triple.",
    ],
  },
  {
    example: "XWing",
    level: ["困难题会用到", "Used in hard puzzles"],
    text: [
      "一个数字在两行里都只剩两个位置，而且正好在相同的两列。这四格连成一个长方形，数字必定占住其中一条对角线，所以这两列的其他格子都可以排除它。行和列互换也一样。",
      "A digit has just two places left in each of two rows, and they are in the same two columns. The four cells form a rectangle, and the digit must take two opposite corners, so you can rule it out in the rest of both columns. Rows and columns can swap roles.",
    ],
  },
  {
    example: "Skyscraper",
    level: ["专家题会用到", "Used in expert puzzles"],
    text: [
      "一个数字在两行里都只剩两个位置，而且其中一头在同一列。这一列只能放一个，所以另外两头至少有一格是它。凡是和这两格都同行、同列或同宫的格子，都可以排除它。换成两列也一样。",
      "A digit has just two places left in each of two rows, and one end of each is in the same column. That column can take only one, so at least one of the other two ends has the digit. You can rule it out in every cell that shares a row, column or box with both ends. Two columns work the same way.",
    ],
  },
  {
    example: "XyWing",
    level: ["专家题会用到", "Used in expert puzzles"],
    text: [
      "找一个只剩两个候选的格子，比如 1 和 2，再找两个和它同行、同列或同宫的格子，一个只剩 1 和 3，另一个只剩 2 和 3。不管中间那格填 1 还是 2，两边总有一格是 3。凡是和这两格都同行、同列或同宫的格子，都可以排除 3。",
      "Find a cell with two candidates, say 1 and 2, and two cells that each share a row, column or box with it: one with 1 and 3, the other with 2 and 3. Whether the first is 1 or 2, one of the others is 3. You can rule out 3 in every cell that shares a row, column or box with both of them.",
    ],
  },
  {
    example: "Swordfish",
    level: ["专家题会用到", "Used in expert puzzles"],
    text: [
      "把 X-Wing 从两行扩大到三行：一个数字在三行里都只剩两三个位置，而且全都落在相同的三列。这三列必定各由其中一行占住，所以三列的其他格子都可以排除它。行和列互换也一样。这一招很少用到。",
      "An X-wing with three rows: a digit has two or three places left in each of them, all within the same three columns. Each row takes one of the columns, so you can rule the digit out in the rest of all three. Rows and columns can swap roles. You will rarely need this one.",
    ],
  },
];

const SOLVED =
  "659178234728634951314259786187463592542981367936725418891342675473516829265897143";

const RULES: Bilingual[] = [
  [
    "棋盘有 9 行、9 列，粗线又把它分成 9 个 3×3 的宫。",
    "The board has 9 rows and 9 columns, and thick lines divide it into 9 boxes of 3×3.",
  ],
  [
    "把空格填满，让每一行、每一列、每一宫里，1 到 9 都正好各出现一次。规则就这么多，不需要算术。",
    "Fill in the empty cells so that every row, every column and every box has each digit from 1 to 9 exactly once. That is the only rule, and it takes no arithmetic.",
  ],
  [
    "开局就有的深色数字是题目，不能改。蓝色数字是你填的，随时可以擦除或撤销。",
    "The dark digits at the start are the puzzle and cannot be changed. The blue ones are yours, to erase or undo at any time.",
  ],
];

const START: Bilingual[] = [
  [
    "先看数字最多的行、列或宫。空格少，最容易看出缺什么。",
    "Look at the fullest rows, columns and boxes. With few gaps, it is easy to see what is missing.",
  ],
  [
    "点一个已有的数字，相同的数字会变黄，方便看它还能填在哪里。",
    "Tap a digit on the board to turn all its copies yellow, and see where else it can go.",
  ],
  [
    "有把握才填。拿不准就打开“笔记”，记下可能的数字，也可以一键填入所有候选。填好数字后，相关格子里的相同笔记会自动清掉。",
    "Fill in a digit only when you are sure. If not, turn on Notes to write down what is possible, or fill in all notes at once. When you fill in a digit, the notes it rules out are removed.",
  ],
  [
    "填好一个数字后，再看看它的同行、同列和同宫，常常又能推出下一个。",
    "After each digit, look again at its row, column and box. One often leads to the next.",
  ],
  [
    "卡住了就点“提示”，它会讲出下一步的理由。有数字填错时，会先标红。",
    "If you are stuck, use Hint. It explains the next step, or marks any wrong digits in red first.",
  ],
];

const BASICS: Bilingual = ["入门", "Basics"];
const GROUPS: Bilingual[] = [
  ["基础技巧", "First techniques"],
  ["困难题的技巧", "For hard puzzles"],
  ["专家题的技巧", "For expert puzzles"],
];

function groupOf(index: number): Bilingual {
  return GROUPS[index < 2 ? 0 : index < 6 ? 1 : 2] ?? BASICS;
}

const slug = (name: string) => name.replace(/(?<!^)[A-Z]/g, "-$&").toLowerCase();

export const LESSONS: Lesson[] = [
  { id: "rules", title: () => pick("规则", "The rules"), group: BASICS, fill: fillRules },
  { id: "start", title: () => pick("从哪里开始", "Where to start"), group: BASICS, fill: fillStart },
  ...TECHNIQUES.map(
    (lesson, index): Lesson => ({
      id: slug(lesson.example),
      title: () => nameTechnique(Technique[lesson.example]),
      group: groupOf(index),
      fill: (words, boards, onDone) => fillTechnique(lesson, words, boards, onDone),
    }),
  ),
];

/** The lesson that covers a technique. Triples are in the lessons on pairs. */
export function lessonFor(technique: Technique): string {
  return slug(Technique[technique] ?? "").replace("triple", "pair");
}

function paragraph(text: string, className = ""): HTMLElement {
  const element = document.createElement("p");
  element.className = className;
  element.textContent = text;
  return element;
}

/** One row, one column and one box, to show what each must hold. */
function fillRules(words: HTMLElement, boards: HTMLElement, onDone: () => void) {
  words.append(...RULES.map((text) => paragraph(pick(...text))));
  const units = [1, 9 + 4, 18 + 6];
  const caption = pick(
    "一行、一列和一宫里，1 到 9 都各出现一次。",
    "A row, a column and a box, each with 1 to 9 once.",
  );
  const diagram = drawDiagram(SOLVED, caption, (cell, index) => {
    cell.classList.toggle(
      "unit",
      units.some((unit) => unitContains(unit, index)),
    );
  });
  boards.append(diagram, buildPractice(SOLVED, null, onDone));
}

function fillStart(words: HTMLElement, _boards: HTMLElement, onDone: () => void) {
  const list = document.createElement("ol");
  list.append(
    ...START.map((text) => {
      const item = document.createElement("li");
      item.textContent = pick(...text);
      return item;
    }),
  );
  const end = pick(
    "这里的每道题都只有一个解，靠推理就能做完，不需要猜。",
    "Every puzzle here has one solution, which you can reach by logic alone. There is no need to guess.",
  );
  words.append(list, paragraph(end));
  // There is nothing to practice here.
  onDone();
}

function fillTechnique(
  { example, level, text }: TechniqueLesson,
  words: HTMLElement,
  boards: HTMLElement,
  onDone: () => void,
) {
  const puzzle = examples[example];
  const game = Game.fromPuzzle(puzzle);
  const step = game.hint()[0];
  game.free();
  if (step?.technique !== Technique[example]) throw new Error(`no ${example} in its example`);

  words.append(paragraph(pick(...level), "lesson-level"), paragraph(pick(...text)));
  const units = unitsOf(step);
  const blockers = blockersOf(step, puzzle);
  const diagram = drawDiagram(puzzle, explain(step, true), (cell, index) => {
    cell.classList.toggle(
      "unit",
      units.some((unit) => unitContains(unit, index)),
    );
    cell.classList.toggle("pattern", step.cells.includes(index));
    cell.classList.toggle("same", blockers.includes(index));
    if (puzzle[index] !== ".") return;
    if (step.removed.some(Boolean)) cell.replaceChildren(...hintNotes(step, index));
    else if (step.cells.includes(index)) setDigit(cell, digitsIn(step.digits)[0] ?? 0);
  });
  boards.append(diagram, buildPractice(puzzle, Technique[example], onDone));
}

/** The units to shade. A naked single is not about one unit, but follows from
    all three around its cell. */
function unitsOf(step: HintStep): number[] {
  const [cell] = step.cells;
  if (step.technique !== Technique.NakedSingle || cell === undefined) return [...step.units];
  return Array.from({ length: 27 }, (_, unit) => unit).filter((unit) => unitContains(unit, cell));
}

/** The digits that keep a hidden single out of the other cells of its box. */
function blockersOf(step: HintStep, puzzle: string): number[] {
  const [box] = step.units;
  if (step.technique !== Technique.HiddenSingle || box === undefined) return [];
  const digit = digitsIn(step.digits).join("");
  const indices = [...puzzle].map((_, index) => index);
  const empty = indices.filter((index) => puzzle[index] === "." && unitContains(box, index));
  return indices.filter(
    (index) =>
      puzzle[index] === digit &&
      empty.some(
        (cell) => cell % 9 === index % 9 || Math.floor(cell / 9) === Math.floor(index / 9),
      ),
  );
}

function drawDiagram(
  digits: string,
  caption: string,
  mark: (cell: HTMLElement, index: number) => void,
): HTMLElement {
  const figure = document.createElement("figure");
  const title = document.createElement("h2");
  title.textContent = pick("例子", "Example");
  const grid = document.createElement("div");
  // The caption says what matters. Reading out 81 cells would not help.
  grid.setAttribute("aria-hidden", "true");
  buildGrid(grid).forEach((cell, index) => {
    const digit = digits[index];
    if (digit !== ".") {
      cell.classList.add("given");
      setDigit(cell, Number(digit));
    }
    mark(cell, index);
  });
  const words = document.createElement("figcaption");
  words.textContent = caption;
  figure.append(title, words, grid);
  return figure;
}
