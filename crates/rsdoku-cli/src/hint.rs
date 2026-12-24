//! Explains hint steps in words.

use rsdoku_core::{DigitSet, Position, Step, Technique, Unit};

pub fn name_technique(technique: Technique) -> &'static str {
    match technique {
        Technique::HiddenSingle => "唯一位置",
        Technique::NakedSingle => "唯一数字",
        Technique::LockedCandidates => "区块排除",
        Technique::NakedPair => "显性数对",
        Technique::HiddenPair => "隐性数对",
        Technique::NakedTriple => "显性三数组",
        Technique::HiddenTriple => "隐性三数组",
        Technique::XWing => "X-Wing",
    }
}

/// Explains a step. `is_first` is false if earlier steps ruled something out.
pub fn explain(step: &Step, is_first: bool) -> String {
    let unit = |index: usize| {
        step.units
            .get(index)
            .copied()
            .map_or(String::new(), name_unit)
    };
    let (first, second) = (unit(0), unit(1));
    let digits = name_digits(step.digits);
    let cell = step.cells.first().copied().map_or(String::new(), name_cell);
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
            let (third, fourth) = (unit(2), unit(3));
            format!(
                "{digits} 在{first}和{second}都只能填在{third}或{fourth}，两处必定各占一个，所以{third}和{fourth}的其他格子不能是 {digits}。"
            )
        }
    }
}

pub fn name_cell(pos: Position) -> String {
    format!("第{}行第{}列", pos.row() + 1, pos.col() + 1)
}

fn name_unit(unit: Unit) -> String {
    match unit {
        Unit::Row(index) => format!("第{}行", index + 1),
        Unit::Col(index) => format!("第{}列", index + 1),
        Unit::Box(index) => format!("第{}宫", index + 1),
    }
}

pub fn name_digits(digits: DigitSet) -> String {
    let digits: Vec<_> = digits.iter().map(|digit| digit.to_string()).collect();
    digits.join("、")
}
