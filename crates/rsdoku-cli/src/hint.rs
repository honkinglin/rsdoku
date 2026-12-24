//! Explains hint steps in words.

use rsdoku_core::{DigitSet, Position, Step, Technique, Unit};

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
    };
    lang.pick(chinese, english)
}

/// Explains a step. `is_first` is false if earlier steps ruled something out.
pub fn explain(step: &Step, is_first: bool, lang: Lang) -> String {
    let unit = |index: usize| {
        let unit = step.units.get(index).copied();
        unit.map_or(String::new(), |unit| name_unit(unit, lang))
    };
    let units = [unit(0), unit(1), unit(2), unit(3)];
    let cell = step.cells.first().copied();
    let cell = cell.map_or(String::new(), |cell| name_cell(cell, lang));
    match lang {
        Lang::Chinese => explain_in_chinese(step, is_first, &units, &cell),
        Lang::English => explain_in_english(step, is_first, &units, &cell),
    }
}

fn explain_in_chinese(step: &Step, is_first: bool, units: &[String; 4], cell: &str) -> String {
    let [first, second, third, fourth] = units;
    let digits = name_digits(step.digits, Lang::Chinese);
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
    }
}

fn explain_in_english(step: &Step, is_first: bool, units: &[String; 4], cell: &str) -> String {
    let [first, second, third, fourth] = units;
    let digits = name_digits(step.digits, Lang::English);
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
    }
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
        Unit::Box(index) => (index, "宫", "box"),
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
