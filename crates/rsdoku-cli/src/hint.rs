//! Explains hint steps in words.

use std::array;

use rsdoku_core::{DigitSet, Position, Rules, Step, Technique, Unit};

use crate::lang::Lang;

pub fn name_technique(technique: Technique, lang: Lang) -> &'static str {
    let (chinese, english) = match technique {
        Technique::HiddenSingle => ("唯一位置", "Hidden single"),
        Technique::NakedSingle => ("唯一数字", "Naked single"),
        Technique::LockedCandidates => ("区块排除", "Locked candidates"),
        Technique::NakedPair => ("显性数对", "Naked pair"),
        Technique::HiddenPair => ("隐性数对", "Hidden pair"),
        Technique::NakedTriple => ("显性三数组", "Naked triple"),
        Technique::HiddenTriple => ("隐性三数组", "Hidden triple"),
        Technique::XWing => ("X-Wing", "X-wing"),
        Technique::Skyscraper => ("摩天楼", "Skyscraper"),
        Technique::XyWing => ("XY-Wing", "XY-wing"),
        Technique::Swordfish => ("剑鱼", "Swordfish"),
        Technique::XyzWing => ("XYZ-Wing", "XYZ-wing"),
        Technique::UniqueRectangle => ("唯一矩形", "Unique rectangle"),
        Technique::SimpleColoring => ("染色法", "Simple coloring"),
        Technique::XyChain => ("XY 链", "XY-chain"),
    };
    lang.pick(chinese, english)
}

/// What to mark on the board before a step is explained: where to look, but not
/// what is there.
pub fn first_look(step: &Step) -> (&[Unit], &[Position]) {
    let (units, cells) = match step.technique {
        Technique::HiddenSingle
        | Technique::LockedCandidates
        | Technique::NakedPair
        | Technique::NakedTriple
        | Technique::HiddenPair
        | Technique::HiddenTriple => (1, 0),
        Technique::XWing | Technique::Skyscraper => (2, 0),
        Technique::Swordfish => (3, 0),
        Technique::NakedSingle
        | Technique::XyWing
        | Technique::XyzWing
        | Technique::UniqueRectangle
        | Technique::SimpleColoring
        | Technique::XyChain => (0, 1),
    };
    (&step.units[..units], &step.cells[..cells])
}

/// Says where to look for a step, and leaves finding it to the player.
pub fn nudge(step: &Step, rules: Rules, lang: Lang) -> String {
    let [first, second, third] = array::from_fn(|index| {
        let unit = step.units.get(index).copied();
        unit.map_or(String::new(), |unit| name_unit(unit, lang))
    });
    let cell = name_cell(step.cells[0], lang);
    let digit = step.digits.iter().next();
    let digit = digit.map_or(String::new(), |digit| digit.to_string());
    let text = match lang {
        Lang::Chinese => match step.technique {
            Technique::HiddenSingle => {
                format!("{first}里，有个数字只剩一个位置。找找是哪个？")
            }
            Technique::NakedSingle => format!("{cell}只剩一个数字可以填。想想是哪个？"),
            Technique::LockedCandidates => {
                format!("看看 {digit} 在{first}里还能填哪儿。这几格有什么共同点？")
            }
            Technique::NakedPair => {
                format!("{first}里，有两格都只能填同样的两个数字。找找看。")
            }
            Technique::NakedTriple => format!("{first}里，有三格正好被三个数字占满。找找看。"),
            Technique::HiddenPair => {
                format!("{first}里，有两个数字只能填在同样的两格。找找看。")
            }
            Technique::HiddenTriple => {
                format!("{first}里，有三个数字只能填在同样的三格。找找看。")
            }
            Technique::XWing | Technique::Skyscraper => {
                format!("看看 {digit} 在{first}和{second}里还能填哪儿。")
            }
            Technique::Swordfish => {
                format!("看看 {digit} 在{first}、{second}和{third}里还能填哪儿。")
            }
            Technique::XyWing | Technique::XyzWing => {
                format!("从{cell}开始，看看和它同行、同列或同宫的格子里，哪些只剩两个候选。")
            }
            Technique::UniqueRectangle => {
                format!("从{cell}开始，找四个能连成长方形的格子，其中三格只剩同样的两个数字。")
            }
            Technique::SimpleColoring => {
                format!("从{cell}开始，看看 {digit} 在哪些行、列、宫里只剩两个位置，把它们连起来。")
            }
            Technique::XyChain => {
                format!("从{cell}开始，沿着只剩两个候选的格子，一格接一格连下去。")
            }
        },
        Lang::English => match step.technique {
            Technique::HiddenSingle => {
                format!("In {first}, one digit has only one place left. Which one?")
            }
            Technique::NakedSingle => format!("Only one digit still fits in {cell}. Which one?"),
            Technique::LockedCandidates => format!(
                "See where {digit} can still go in {first}. What do those cells have in common?"
            ),
            Technique::NakedPair => format!(
                "In {first}, two cells can only hold the same two digits. Can you find them?"
            ),
            Technique::NakedTriple => {
                format!("In {first}, three cells use up three digits. Can you find them?")
            }
            Technique::HiddenPair => format!(
                "In {first}, two digits can only go in the same two cells. Can you find them?"
            ),
            Technique::HiddenTriple => format!(
                "In {first}, three digits can only go in the same three cells. Can you find them?"
            ),
            Technique::XWing | Technique::Skyscraper => {
                format!("See where {digit} can still go in {first} and {second}.")
            }
            Technique::Swordfish => {
                format!("See where {digit} can still go in {first}, {second} and {third}.")
            }
            Technique::XyWing | Technique::XyzWing => format!(
                "Start from {cell}. Which cells that share a row, column or box with it have just two candidates?"
            ),
            Technique::UniqueRectangle => format!(
                "Start from {cell}. Find four cells that form a rectangle, where three can only be the same two digits."
            ),
            Technique::SimpleColoring => format!(
                "Start from {cell}. Find rows, columns and boxes where {digit} has just two places, and link them up."
            ),
            Technique::XyChain => {
                format!("Start from {cell} and go from one cell with two candidates to the next.")
            }
        },
    };
    if rules == Rules::Diagonal {
        name_diagonals(&text)
    } else {
        text
    }
}

/// Explains a step. `is_first` is false if earlier steps ruled something out.
pub fn explain(step: &Step, is_first: bool, rules: Rules, lang: Lang) -> String {
    let unit = |index: usize| {
        let unit = step.units.get(index).copied();
        unit.map_or(String::new(), |unit| name_unit(unit, lang))
    };
    let cell = |index: usize| {
        let cell = step.cells.get(index).copied();
        cell.map_or(String::new(), |cell| name_cell(cell, lang))
    };
    let units = array::from_fn(unit);
    let cells = array::from_fn(cell);
    let text = match lang {
        Lang::Chinese => explain_in_chinese(step, is_first, &units, &cells),
        Lang::English => explain_in_english(step, is_first, &units, &cells),
    };
    if rules == Rules::Diagonal {
        name_diagonals(&text)
    } else {
        text
    }
}

/// Adds the diagonals to where a text lists the kinds of units.
fn name_diagonals(text: &str) -> String {
    text.replace("同行、同列或同宫", "同行、同列、同宫或同对角线")
        .replace("某一行、列或宫里", "某一行、列、宫或对角线里")
        .replace("row, column or box", "row, column, box or diagonal")
        .replace("In the diagonal", "On the diagonal")
        .replace("in the diagonal", "on the diagonal")
}

fn explain_in_chinese(
    step: &Step,
    is_first: bool,
    units: &[String; 6],
    cells: &[String; 4],
) -> String {
    let [first, second, third, fourth, fifth, sixth] = units;
    let [cell, cell_b, cell_c, cell_d] = cells;
    let digits = name_digits(step.digits, Lang::Chinese);
    let (pair, shared) = split_digits(step);
    let pair = join(pair, " 或 ");
    let count = if step.cells.len() == 2 { "两" } else { "三" };

    match step.technique {
        Technique::HiddenSingle => format!("{first}里，{digits} 只能填在{cell}。"),
        Technique::NakedSingle if is_first => {
            format!("{cell}只能填 {digits}，其他数字在同行、同列或同宫里都有了。")
        }
        Technique::NakedSingle => {
            format!("{cell}只剩 {digits} 可以填，其他数字要么已经出现，要么刚被排除。")
        }
        Technique::LockedCandidates => format!(
            "{first}的 {digits} 只能填在它和{second}相交的格子里，所以{second}的其他格子不能是 {digits}。"
        ),
        Technique::NakedPair | Technique::NakedTriple => format!(
            "{first}里，这{count}格只能填 {digits}，正好占满，所以{first}的其他格子不能是 {digits}。"
        ),
        Technique::HiddenPair | Technique::HiddenTriple => {
            format!("{first}里，{digits} 只能填在这{count}格，所以这{count}格不能填别的数字。")
        }
        Technique::XWing => {
            format!(
                "{digits} 在{first}和{second}都只能填在{third}或{fourth}，两处必定各占一个，所以{third}和{fourth}的其他格子不能是 {digits}。"
            )
        }
        Technique::Skyscraper => format!(
            "{digits} 在{first}和{second}都只剩两个位置，其中各有一个在{third}。{third}只能有一个 {digits}，所以{cell_c}和{cell_d}至少有一格是 {digits}。凡是和这两格都同行、同列或同宫的格子，不能是 {digits}。"
        ),
        Technique::XyWing => format!(
            "{cell}只能是 {pair}。不管是哪个，{cell_b}和{cell_c}总有一格只剩 {shared}。凡是和这两格都同行、同列或同宫的格子，不能是 {shared}。"
        ),
        Technique::Swordfish => format!(
            "{digits} 在{first}、{second}和{third}都只能填在{fourth}、{fifth}或{sixth}，三处必定各占一个，所以{fourth}、{fifth}和{sixth}的其他格子不能是 {digits}。"
        ),
        Technique::XyzWing => format!(
            "{cell}只能是 {}。不管是哪个，它和{cell_b}、{cell_c}这三格里总有一格是 {shared}。凡是和这三格都同行、同列或同宫的格子，不能是 {shared}。",
            join(step.digits, " 或 ").replacen(" 或 ", "、", 1)
        ),
        Technique::UniqueRectangle => {
            let either = join(step.digits, " 或 ");
            format!(
                "{cell}、{cell_b}和{cell_c}都只能是 {either}，和{cell_d}正好是长方形的四个角。如果{cell_d}也是 {either}，这两个数字在四格里就能互换，题目会有两个解。所以它不能是 {either}。"
            )
        }
        Technique::SimpleColoring => format!(
            "{}：这条线上相邻的两格，都是 {digits} 在某一行、列或宫里仅有的两个位置，所以隔一格是，隔一格不是，两头总有一格是 {digits}。凡是和两头都同行、同列或同宫的格子，不能是 {digits}。",
            name_chain(step, Lang::Chinese)
        ),
        Technique::XyChain => format!(
            "{}：这些格子都只剩两个候选。如果第一格不是 {shared}，后面的就一格接一格定下来，最后一格是 {shared}。所以两头总有一格是 {shared}。凡是和两头都同行、同列或同宫的格子，不能是 {shared}。",
            name_chain(step, Lang::Chinese)
        ),
    }
}

fn explain_in_english(
    step: &Step,
    is_first: bool,
    units: &[String; 6],
    cells: &[String; 4],
) -> String {
    let [first, second, third, fourth, fifth, sixth] = units;
    let [cell, cell_b, cell_c, cell_d] = cells;
    let digits = name_digits(step.digits, Lang::English);
    let (pair, shared) = split_digits(step);
    let pair = list_in_english(pair, "or");
    let count = if step.cells.len() == 2 {
        "two"
    } else {
        "three"
    };

    match step.technique {
        Technique::HiddenSingle => format!("In {first}, {digits} can only go in {cell}."),
        Technique::NakedSingle if is_first => format!(
            "Only {digits} fits in {cell}. The other digits are already in its row, column or box."
        ),
        Technique::NakedSingle => format!(
            "Only {digits} is left for {cell}. The other digits are in its row, column or box, or were just ruled out."
        ),
        Technique::LockedCandidates => format!(
            "In {first}, {digits} can only go where it crosses {second}, so {digits} is ruled out in the rest of {second}."
        ),
        Technique::NakedPair | Technique::NakedTriple => format!(
            "In {first}, these {count} cells can only hold {digits}, which they use up. The rest of {first} cannot be {}.",
            list_in_english(step.digits, "or")
        ),
        Technique::HiddenPair | Technique::HiddenTriple => format!(
            "In {first}, {digits} can only go in these {count} cells, so the cells cannot hold anything else."
        ),
        Technique::XWing => format!(
            "In {first} and {second}, {digits} can only go in {third} or {fourth}. They must take one each, so {digits} is ruled out in the rest of {third} and {fourth}."
        ),
        Technique::Skyscraper => format!(
            "In {first} and {second}, {digits} has two places each, and one of each is in {third}. Only one of those can be {digits}, so {cell_c} or {cell_d} must be. That rules out {digits} in every cell that shares a row, column or box with each of the two."
        ),
        Technique::XyWing => format!(
            "The cell in {cell} is {pair}. Either way, {cell_b} or {cell_c} is left with only {shared}. That rules out {shared} in every cell that shares a row, column or box with each of the two."
        ),
        Technique::Swordfish => format!(
            "In {first}, {second} and {third}, {digits} can only go in {fourth}, {fifth} or {sixth}. They must take one each, so {digits} is ruled out in the rest of {fourth}, {fifth} and {sixth}."
        ),
        Technique::XyzWing => format!(
            "The cell in {cell} is {}. Whichever it is, that cell, {cell_b} or {cell_c} is {shared}. That rules out {shared} in every cell that shares a row, column or box with each of the three.",
            list_in_english(step.digits, "or")
        ),
        Technique::UniqueRectangle => {
            let either = list_in_english(step.digits, "or");
            format!(
                "Three corners of a rectangle, {cell}, {cell_b} and {cell_c}, can only be {either}. If {cell_d} were {either} too, the digits could swap places and the puzzle would have two solutions. So it is neither."
            )
        }
        Technique::SimpleColoring => format!(
            "{}: each two neighbors in this chain are the only places for {digits} in a row, column or box. So every other cell is {digits}, and one of the two ends must be. That rules out {digits} in every cell that shares a row, column or box with both ends.",
            name_chain(step, Lang::English)
        ),
        Technique::XyChain => format!(
            "{}: each of these cells has two candidates. If the first is not {shared}, each one settles the next, and the last is {shared}. So one of the two ends is {shared}. That rules out {shared} in every cell that shares a row, column or box with both ends.",
            name_chain(step, Lang::English)
        ),
    }
}

/// The digits of a pattern that it does not rule out, and the one it does.
fn split_digits(step: &Step) -> (DigitSet, String) {
    let removed = step.removed.iter();
    let removed = removed.fold(DigitSet::EMPTY, |all, &(_, digits)| all.union(digits));
    let pair = step.digits.intersection(removed.complement());
    (pair, join(removed, ""))
}

/// The cells of a chain in order, in short.
fn name_chain(step: &Step, lang: Lang) -> String {
    let cells: Vec<_> = step
        .cells
        .iter()
        .map(|pos| {
            let (row, col) = (pos.row() + 1, pos.col() + 1);
            match lang {
                Lang::Chinese => format!("{row}行{col}列"),
                Lang::English => format!("r{row}c{col}"),
            }
        })
        .collect();
    cells.join(" → ")
}

pub fn name_cell(pos: Position, lang: Lang) -> String {
    let (row, col) = (pos.row() + 1, pos.col() + 1);
    match lang {
        Lang::Chinese => format!("第{row}行第{col}列"),
        Lang::English => format!("row {row}, column {col}"),
    }
}

fn name_unit(unit: Unit, lang: Lang) -> String {
    let (index, chinese, english) = match unit {
        Unit::Row(index) => (index, "行", "row"),
        Unit::Col(index) => (index, "列", "column"),
        Unit::Box(index) | Unit::MiniBox(index) => (index, "宫", "box"),
        Unit::Diagonal(index) => {
            let (chinese, english) = if index == 0 {
                ("左上到右下的对角线", "the diagonal from the top left")
            } else {
                ("右上到左下的对角线", "the diagonal from the top right")
            };
            return lang.pick(chinese, english).to_owned();
        }
    };
    match lang {
        Lang::Chinese => format!("第{}{chinese}", index + 1),
        Lang::English => format!("{english} {}", index + 1),
    }
}

pub fn name_digits(digits: DigitSet, lang: Lang) -> String {
    match lang {
        Lang::Chinese => join(digits, "、"),
        Lang::English => list_in_english(digits, "and"),
    }
}

fn list_in_english(digits: DigitSet, word: &str) -> String {
    let list = join(digits, ", ");
    match list.rsplit_once(", ") {
        Some((others, last)) => format!("{others} {word} {last}"),
        None => list,
    }
}

fn join(digits: DigitSet, separator: &str) -> String {
    let digits: Vec<_> = digits.iter().map(|digit| digit.to_string()).collect();
    digits.join(separator)
}
