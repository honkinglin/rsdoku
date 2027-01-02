// The words of the lessons. The build puts them into pages, so this file must
// work without a browser.
import type examples from "./examples.json";
import { type Bilingual, NAMES, slug } from "./lesson-names.ts";

type Example = keyof typeof examples;
type TechniqueLesson = { example: Example; level: Bilingual; text: Bilingual };

export interface Lesson {
  /** Its name in the address. */
  id: string;
  title: Bilingual;
  group: Bilingual;
  /** Which puzzles it takes. */
  level?: Bilingual;
  /** Things to do, before the text. */
  list?: Bilingual[];
  text: Bilingual[];
  /** The technique to show and practice. */
  example?: Example;
  /** A whole game to go on with. */
  game?: { link: string; label: Bilingual };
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
  {
    example: "XyzWing",
    level: ["大师题会用到", "Used in master puzzles"],
    text: [
      "和 XY-Wing 很像，只是中间那格有三个候选，比如 1、2 和 3。另外两格都和它同行、同列或同宫，一个只剩 1 和 3，另一个只剩 2 和 3。不管中间填几，这三格里总有一格是 3。凡是和这三格都同行、同列或同宫的格子，都可以排除 3。中间那格也算在内，所以能排除的格子比 XY-Wing 少。",
      "Like an XY-wing, but the middle cell has three candidates, say 1, 2 and 3. Two cells each share a row, column or box with it: one with 1 and 3, the other with 2 and 3. Whatever the middle one is, one of the three cells is 3. You can rule out 3 in every cell that shares a row, column or box with all three. The middle one counts too, so fewer cells are affected than in an XY-wing.",
    ],
  },
  {
    example: "UniqueRectangle",
    level: ["大师题会用到", "Used in master puzzles"],
    text: [
      "这一招靠的是“题目只有一个解”。找两行、两列、两宫里的四格，正好是长方形的四个角，其中三格都只剩同样的两个候选，比如 4 和 7。如果第四格也填 4 或 7，这四格的 4 和 7 就能整个互换，题目会有两个解。所以第四格可以排除 4 和 7。这里的题都只有一个解，可以放心用；别处来的题要先确认这一点。",
      "This one relies on the puzzle having only one solution. Find four cells in two rows, two columns and two boxes that form a rectangle, three of them with the same two candidates, say 4 and 7. If the fourth were 4 or 7 too, the two digits could swap places in all four cells, for a second solution. So you can rule out both in the fourth. Every puzzle here has one solution. With puzzles from elsewhere, make sure of that first.",
    ],
  },
  {
    example: "SimpleColoring",
    level: ["大师题会用到", "Used in master puzzles"],
    text: [
      "只看一个数字。它在某一行、列或宫里只剩两个位置时，一格是，另一格就不是。把这样的两格一对接一对连起来，用两种颜色交替涂，必定有一种颜色全是这个数字。两头颜色不同时，总有一头是它，所以凡是和两头都同行、同列或同宫的格子，都可以排除它。做题时可以用“涂色”工具来标。",
      "Follow one digit. Where it has just two places left in a row, column or box, one of them has it and the other does not. Link such pairs into a chain and color the cells in turns: one color has the digit everywhere, the other nowhere. If the ends differ in color, one of them has it, so you can rule it out in every cell that shares a row, column or box with both ends. In a game, the Color tool helps you keep track.",
    ],
  },
  {
    example: "XyChain",
    level: ["大师题会用到", "Used in master puzzles"],
    text: [
      "XY-Wing 的加长版。把只剩两个候选的格子连成一串，每一格都和下一格同行、同列或同宫，并且有一个相同的候选。假设第一格不是 3，它就是另一个数字，下一格也跟着定下来，一格接一格推到最后。如果最后一格因此是 3，那不管怎样，两头总有一格是 3。凡是和两头都同行、同列或同宫的格子，都可以排除 3。",
      "A longer XY-wing. Link cells with two candidates, so that each shares a candidate, and a row, column or box, with the next. Say the first is not 3. Then it is its other digit, which settles the next cell, and so on to the last. If that one turns out to be 3, one of the two ends is 3 either way. You can rule out 3 in every cell that shares a row, column or box with both ends.",
    ],
  },
];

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
    "卡住了就点“提示”，它先告诉你往哪儿看，想不出来，再点“告诉我”看讲解。有数字填错时，会先标红，还可以一键回到出错之前。",
    "If you are stuck, use Hint. It first tells you where to look, and “Show me” explains the step. It marks any wrong digits in red first, and can take you back to before the mistake.",
  ],
];

const LOGIC: Bilingual = [
  "这里的每道题都只有一个解，靠推理就能做完，不需要猜。",
  "Every puzzle here has one solution, which you can reach by logic alone. There is no need to guess.",
];

const MINI: Bilingual[] = [
  [
    "6×6 数独是小一号的数独，只用 1 到 6。每一行、每一列、每个粗线框出的宫里，1 到 6 都正好各出现一次。这里的宫是两行三列，不是正方形。",
    "A 6×6 Sudoku is a smaller one that only takes the digits 1 to 6. Each row, each column and each box with heavy lines has them exactly once. Here a box is two rows high and three columns wide.",
  ],
  [
    "它几分钟就能做完，很适合第一次玩，或者带孩子一起玩。看法和大棋盘完全一样：盯住一个数字，看它在一个宫里还能填哪儿。",
    "It only takes a few minutes, which makes it a good first puzzle, or one to do with children. You solve it just like a large one: follow one digit and see where it can still go in a box.",
  ],
];

const DIAGONAL: Bilingual[] = [
  [
    "对角线数独又叫 X 数独。普通规则都不变，只多一条：两条长对角线上，1 到 9 也都正好各出现一次。棋盘上用细线标出了它们。",
    "Diagonal Sudoku is also known as Sudoku X. All the usual rules hold, and there is one more: both long diagonals have each digit from 1 to 9 exactly once, too. Thin lines on the board mark them.",
  ],
  [
    "把对角线当成另外的行来看就行。盯住一个数字，看它在对角线上还能填哪儿；同行、同列、同宫已经有它的格子都不行。前面学的技巧，在对角线上也都能用。",
    "Treat the diagonals like two more rows. Follow one digit and see where it can still go on a diagonal: cells with that digit in their row, column or box are out. All the techniques work on diagonals, too.",
  ],
  [
    "中间那格同时在两条对角线上，一填上就能排除很多地方，不妨先看它。因为线索更多，题目给出的数字比普通数独少。",
    "The cell in the center is on both diagonals, so filling it in rules out a lot. It is a good place to look first. As there is more to go on, these puzzles start with fewer digits.",
  ],
];

const BASICS: Bilingual = ["入门", "Basics"];
const VARIANTS: Bilingual = ["其他玩法", "Other ways to play"];
/** A whole game for those who have only just learned the rules. */
const FIRST_GAME = { link: "#mini", label: ["先玩一局 6×6 小数独", "Start with a small 6×6 puzzle"] as Bilingual };
const GROUPS: Bilingual[] = [
  ["基础技巧", "First techniques"],
  ["困难题的技巧", "For hard puzzles"],
  ["专家题的技巧", "For expert puzzles"],
  ["大师题的技巧", "For master puzzles"],
];

function groupOf(index: number): Bilingual {
  return GROUPS[index < 2 ? 0 : index < 6 ? 1 : index < 9 ? 2 : 3] ?? BASICS;
}

export const LESSONS: Lesson[] = [
  { id: "rules", title: ["规则", "The rules"], group: BASICS, text: RULES, game: FIRST_GAME },
  { id: "start", title: ["从哪里开始", "Where to start"], group: BASICS, list: START, text: [LOGIC], game: FIRST_GAME },
  ...TECHNIQUES.map(
    ({ example, level, text }, index): Lesson => ({
      id: slug(example),
      title: NAMES[example],
      group: groupOf(index),
      level,
      text: [text],
      example,
      game: { link: `#skill/${slug(example)}`, label: ["做一整局要用到它的题", "Play a whole puzzle that takes it"] },
    }),
  ),
  {
    id: "mini",
    title: ["6×6 迷你数独", "Mini Sudoku, 6×6"],
    group: VARIANTS,
    text: MINI,
    game: { link: "#mini", label: ["玩一局 6×6 数独", "Play a 6×6 Sudoku"] },
  },
  {
    id: "diagonal",
    title: ["对角线数独", "Diagonal Sudoku"],
    group: VARIANTS,
    text: DIAGONAL,
    game: { link: "#diagonal", label: ["玩一局对角线数独", "Play a diagonal Sudoku"] },
  },
];
