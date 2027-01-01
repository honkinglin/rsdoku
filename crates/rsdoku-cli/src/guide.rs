//! Teaches the rules and techniques, a page at a time.

use crate::lang::Lang;

pub struct Page {
    pub title: &'static str,
    pub paragraphs: &'static [&'static str],
}

/// How many pages there are, in either language.
pub const PAGES: usize = CHINESE.len();

pub fn page(index: usize, lang: Lang) -> &'static Page {
    &lang.pick(CHINESE, ENGLISH)[index]
}

const CHINESE: &[Page] = &[
    Page {
        title: "规则",
        paragraphs: &[
            "棋盘有 9 行、9 列，粗线又把它分成 9 个 3×3 的宫。",
            "把空格填满，让每一行、每一列、每一宫里，1 到 9 都正好各出现一次。",
            "这里的每道题都只有一个解，靠推理就能做完，不需要猜。",
        ],
    },
    Page {
        title: "从哪里开始",
        paragraphs: &[
            "先看数字最多的行、列或宫，空格少，最容易看出缺什么。",
            "把光标移到一个数字上，相同的数字会变色，方便看它还能填在哪里。",
            "有把握才填。拿不准就按 n 记笔记，或者按 f 填入所有候选。",
            "卡住了就按 ?，它会讲出下一步的理由。",
        ],
    },
    Page {
        title: "唯一位置（简单题只用这一招）",
        paragraphs: &[
            "盯住一个数字，看它在某一宫里还能填哪儿。",
            "同行、同列已经有这个数字的格子都不行，如果只剩一格，就是它。",
            "行和列也可以这样找。",
        ],
    },
    Page {
        title: "唯一数字（普通题会用到）",
        paragraphs: &[
            "换个角度，盯住一个空格，把同行、同列、同宫里出现过的数字都排除。",
            "只剩一个数字时，就填它。",
        ],
    },
    Page {
        title: "区块排除（困难题会用到）",
        paragraphs: &[
            "如果一个数字在某一行里只能填在同一个宫，那它一定在这几格当中，这个宫的其他格子就可以排除它。",
            "换成列，或者把宫和行、列反过来，也一样。",
        ],
    },
    Page {
        title: "数对和三数组（困难题会用到）",
        paragraphs: &[
            "显性：同一宫里有两格都只能填同样的两个数字，其他格子就可以排除这两个数字。",
            "隐性：有两个数字在一宫里都只能填在同样的两格，这两格就不能填别的数字。",
            "行和列也一样。三个数字占三格时叫三数组，道理相同。",
        ],
    },
    Page {
        title: "X-Wing（困难题会用到）",
        paragraphs: &[
            "一个数字在两行里都只剩两个位置，而且正好在相同的两列。",
            "这四格连成一个长方形，数字必定占住其中一条对角线，所以这两列的其他格子都可以排除它。",
            "行和列互换也一样。",
        ],
    },
    Page {
        title: "摩天楼（专家题会用到）",
        paragraphs: &[
            "一个数字在两行里都只剩两个位置，而且其中一头在同一列。",
            "这一列只能放一个，所以另外两头至少有一格是它。",
            "凡是和这两格都同行、同列或同宫的格子，都可以排除它。换成两列也一样。",
        ],
    },
    Page {
        title: "XY-Wing（专家题会用到）",
        paragraphs: &[
            "找一个只剩 1 和 2 的格子，再找两个和它同行、同列或同宫的格子，一个只剩 1 和 3，另一个只剩 2 和 3。",
            "不管中间那格填几，两边总有一格是 3。",
            "凡是和这两格都同行、同列或同宫的格子，都可以排除 3。",
        ],
    },
    Page {
        title: "剑鱼（专家题偶尔会用到）",
        paragraphs: &[
            "把 X-Wing 从两行扩大到三行。",
            "一个数字在三行里都只剩两三个位置，而且全都落在相同的三列，这三列的其他格子就可以排除它。",
            "行和列互换也一样。",
        ],
    },
    Page {
        title: "XYZ-Wing（大师题会用到）",
        paragraphs: &[
            "和 XY-Wing 很像，但中间那格有三个候选，比如 1、2 和 3。另外两格和它同行、同列或同宫，一个只剩 1 和 3，另一个只剩 2 和 3。",
            "不管中间填几，这三格里总有一格是 3。",
            "凡是和这三格都同行、同列或同宫的格子，都可以排除 3。",
        ],
    },
    Page {
        title: "唯一矩形（大师题会用到）",
        paragraphs: &[
            "两行、两列、两宫里的四格正好是长方形的四个角，其中三格都只剩同样的两个候选。",
            "如果第四格也填其中一个，这两个数字就能互换，题目会有两个解。",
            "这里的题都只有一个解，所以第四格可以排除这两个数字。",
        ],
    },
    Page {
        title: "染色法（大师题会用到）",
        paragraphs: &[
            "只看一个数字。它在某一行、列或宫里只剩两个位置时，一格是，另一格就不是。",
            "把这样的两格一对接一对连成一串，隔一格是，隔一格不是。",
            "一串有偶数格时，两头总有一格是它。凡是和两头都同行、同列或同宫的格子，都可以排除它。",
        ],
    },
    Page {
        title: "XY 链（大师题会用到）",
        paragraphs: &[
            "把只剩两个候选的格子连成一串，每一格都和下一格同行、同列或同宫，并且有一个相同的候选。",
            "假设第一格不是 3，后面的就一格接一格定下来。如果最后一格因此是 3，那两头总有一格是 3。",
            "凡是和两头都同行、同列或同宫的格子，都可以排除 3。",
        ],
    },
    Page {
        title: "对角线数独（另一种玩法）",
        paragraphs: &[
            "多一条规则：两条长对角线上，1 到 9 也都正好各出现一次。棋盘上用小点标出了它们。",
            "前面的技巧在对角线上都适用。中间那格同时在两条对角线上。",
            "按 g 打开新游戏，再按 x 切换到这种玩法。",
        ],
    },
    Page {
        title: "6×6 迷你数独（几分钟一局）",
        paragraphs: &[
            "盘面更小，只用 1 到 6。每一行、每一列、每个两行三列的宫里，1 到 6 各出现一次。",
            "适合第一次玩，也适合抽空来一局。前面学的技巧都能用。",
            "按 g 开始新游戏，再按 m 换成这种玩法。",
        ],
    },
];

const ENGLISH: &[Page] = &[
    Page {
        title: "Rules",
        paragraphs: &[
            "The board has 9 rows and 9 columns. Thick lines divide it into 9 boxes of 3x3.",
            "Fill in the empty cells so that every row, column and box has each digit from 1 to 9 exactly once.",
            "Every puzzle here has one solution, which you can reach by logic alone.",
        ],
    },
    Page {
        title: "Where to start",
        paragraphs: &[
            "Look at the fullest rows, columns and boxes first.",
            "Move to a digit to highlight its copies and see where else it can go.",
            "Fill in a digit only when you are sure. If not, press n to take notes, or f to note all candidates.",
            "If you are stuck, press ? and the next step is explained.",
        ],
    },
    Page {
        title: "Hidden single (easy puzzles)",
        paragraphs: &[
            "Follow one digit and see where it can still go in a box.",
            "Cells with that digit in their row or column are out. If one cell is left, that is the place.",
            "Rows and columns work the same way.",
        ],
    },
    Page {
        title: "Naked single (normal puzzles)",
        paragraphs: &[
            "Look at one empty cell and cross off every digit already in its row, column or box.",
            "If one digit is left, fill it in.",
        ],
    },
    Page {
        title: "Locked candidates (hard puzzles)",
        paragraphs: &[
            "If the only places for a digit in a row are all in the same box, you can rule it out in the rest of that box.",
            "The same goes for columns, and the other way round, from a box to a row or column.",
        ],
    },
    Page {
        title: "Pairs and triples (hard puzzles)",
        paragraphs: &[
            "Naked: if two cells in a box can only hold the same two digits, rule those digits out in the rest of the box.",
            "Hidden: if two digits can only go in the same two cells of a box, nothing else can go there.",
            "Rows and columns work the same way, and so do three digits in three cells.",
        ],
    },
    Page {
        title: "X-wing (hard puzzles)",
        paragraphs: &[
            "A digit has two places left in each of two rows, in the same two columns.",
            "The four cells form a rectangle, and the digit takes two opposite corners. Rule it out in the rest of both columns.",
            "Rows and columns can swap roles.",
        ],
    },
    Page {
        title: "Skyscraper (expert puzzles)",
        paragraphs: &[
            "A digit has two places left in each of two rows, and one end of each is in the same column.",
            "That column takes only one, so at least one of the other two ends has the digit.",
            "Rule it out in cells that share a row, column or box with both ends. Two columns work the same way.",
        ],
    },
    Page {
        title: "XY-wing (expert puzzles)",
        paragraphs: &[
            "Find a cell with only 1 and 2, and two cells that share a row, column or box with it: one with 1 and 3, one with 2 and 3.",
            "Whatever the first is, one of the others is 3.",
            "Rule out 3 in cells that share a row, column or box with both of them.",
        ],
    },
    Page {
        title: "Swordfish (some expert puzzles)",
        paragraphs: &[
            "An X-wing with three rows.",
            "A digit has two or three places left in each of them, all in the same three columns. Rule it out in the rest of those columns.",
            "Rows and columns can swap roles.",
        ],
    },
    Page {
        title: "XYZ-wing (master puzzles)",
        paragraphs: &[
            "Like an XY-wing, but the middle cell has three candidates, say 1, 2 and 3. The other two have 1 and 3, and 2 and 3.",
            "Whatever the middle one is, one of the three cells is 3.",
            "Rule out 3 in cells that share a row, column or box with all three.",
        ],
    },
    Page {
        title: "Unique rectangle (master puzzles)",
        paragraphs: &[
            "Four cells in two rows, two columns and two boxes form a rectangle. Three of them have the same two candidates.",
            "If the fourth took one of those too, the two digits could swap places, for a second solution.",
            "Every puzzle here has just one, so rule both out in the fourth.",
        ],
    },
    Page {
        title: "Simple coloring (master puzzles)",
        paragraphs: &[
            "Follow one digit. Where it has just two places left in a row, column or box, one has it and the other does not.",
            "Link such pairs into a chain. Every other cell has the digit.",
            "With an even number of cells, one of the ends has it. Rule it out in cells that share a row, column or box with both ends.",
        ],
    },
    Page {
        title: "XY-chain (master puzzles)",
        paragraphs: &[
            "Link cells with two candidates. Each shares a candidate, and a row, column or box, with the next.",
            "Say the first is not 3. Then each cell settles the next. If that makes the last one 3, one of the ends is 3 either way.",
            "Rule out 3 in cells that share a row, column or box with both ends.",
        ],
    },
    Page {
        title: "Diagonal Sudoku (more rules)",
        paragraphs: &[
            "Both long diagonals, marked with dots, also have each digit from 1 to 9 exactly once.",
            "All techniques work on them too. The cell in the center is on both.",
            "Press g for a new game, then x to switch to this one.",
        ],
    },
    Page {
        title: "Mini Sudoku, 6×6 (a quick game)",
        paragraphs: &[
            "A smaller board with the digits 1 to 6. Each row, column and box of two rows by three columns has them all once.",
            "Good for a first puzzle or a short break. All techniques work here too.",
            "Press g for a new game, then m to switch to this one.",
        ],
    },
];

// Fails to compile if a page is missing in one language.
const _: () = assert!(CHINESE.len() == ENGLISH.len());
