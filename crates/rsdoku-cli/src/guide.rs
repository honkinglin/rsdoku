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
];

// Fails to compile if a page is missing in one language.
const _: () = assert!(CHINESE.len() == ENGLISH.len());
