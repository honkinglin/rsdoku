//! Draws the game.

use std::time::Duration;

use chrono::{Datelike, NaiveDate};
use ratatui::Frame;
use ratatui::buffer::Buffer;
use ratatui::layout::Rect;
use ratatui::style::{Color, Modifier, Style, Stylize};
use ratatui::text::{Line, Span};
use rsdoku_core::{Difficulty, DigitSet, Position, Rules, Unit};
use unicode_width::UnicodeWidthChar;

use crate::app::{App, Panel};
use crate::guide::{PAGES, page as guide_page};
use crate::hint::{explain, name_digits, name_technique, nudge};
use crate::lang::Lang;
use crate::stats::{Category, Stats};

const PANEL_WIDTH: u16 = 34;
const GAP: u16 = 3;

/// The size of the board. Both dimensions include the outer border.
#[derive(Clone, Copy, PartialEq, Eq)]
struct Size {
    spacing: Spacing,
    /// How many rows and columns there are.
    count: u16,
    /// How many rows a box has. All have three columns.
    box_rows: u16,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Spacing {
    /// Lines between all cells, and room for nine notes in each.
    Large,
    /// Lines between boxes only, for ordinary windows.
    Compact,
}

impl Spacing {
    const fn cell(self) -> (u16, u16) {
        match self {
            Self::Large => (5, 3),
            Self::Compact => (3, 1),
        }
    }

    const fn has_line(self, boundary: u16, in_box: u16) -> bool {
        matches!(self, Self::Large) || boundary.is_multiple_of(in_box)
    }

    /// Where the line before cell `index` is, given the size of a cell and how
    /// many of them a box has in this direction.
    const fn line(self, index: u16, cell: u16, in_box: u16) -> u16 {
        match self {
            Self::Large => index * (cell + 1),
            Self::Compact => index * cell + index.div_ceil(in_box),
        }
    }
}

impl Size {
    const fn new(spacing: Spacing, rules: Rules) -> Self {
        let (count, box_rows) = match rules {
            Rules::Mini => (6, 2),
            _ => (9, 3),
        };
        Self {
            spacing,
            count,
            box_rows,
        }
    }

    const fn board(self) -> (u16, u16) {
        let (width, height) = self.spacing.cell();
        (
            self.spacing.line(self.count, width, 3) + 1,
            self.spacing.line(self.count, height, self.box_rows) + 1,
        )
    }

    /// Where a cell is, relative to the board.
    const fn cell_area(self, pos: Position) -> Rect {
        let (width, height) = self.spacing.cell();
        let (row, col) = (pos.row() as u16, pos.col() as u16);
        let (x, y) = match self.spacing {
            Spacing::Large => (col * (width + 1) + 1, row * (height + 1) + 1),
            Spacing::Compact => (
                col * width + col / 3 + 1,
                row * height + row / self.box_rows + 1,
            ),
        };
        Rect::new(x, y, width, height)
    }
}

pub fn draw(frame: &mut Frame, app: &App) {
    let area = frame.area();
    let fits = |size: Size| {
        let (width, height) = size.board();
        area.width >= width + GAP + PANEL_WIDTH && area.height >= height + 2
    };
    let rules = app.game.givens().rules();
    let large = Size::new(Spacing::Large, rules);
    let size = if fits(large) {
        large
    } else {
        Size::new(Spacing::Compact, rules)
    };
    let (width, height) = size.board();
    if area.width < width || area.height < height + 2 {
        let height = height + 2;
        let message = match app.lang {
            Lang::Chinese => format!("窗口太小，至少要 {width}×{height} 才放得下棋盘"),
            Lang::English => format!("The board needs a window of at least {width}x{height}"),
        };
        let lines = wrap(&message, area.width).into_iter().map(Line::from);
        draw_lines(frame.buffer_mut(), area, lines);
        return;
    }

    let beside = area.width >= width + GAP + PANEL_WIDTH;
    if !beside && matches!(app.panel, Panel::Guide(_) | Panel::Stats { .. }) {
        // It would not fit below the board, and is not about it.
        let lines = panel_lines(app, area.width);
        draw_lines(frame.buffer_mut(), area, lines);
        return;
    }
    let total_width = if beside {
        width + GAP + PANEL_WIDTH
    } else {
        width
    };
    let left = area.x + (area.width - total_width) / 2;
    let buffer = frame.buffer_mut();

    let title = Rect::new(left, area.y, area.right() - left, 1);
    draw_lines(buffer, title, [title_line(app)]);
    let board = Rect::new(left, area.y + 2, width, height);
    draw_board(buffer, board, size, app);

    let panel = if beside {
        let x = board.right() + GAP;
        Rect::new(x, board.y, PANEL_WIDTH, area.bottom() - board.y)
    } else {
        let y = (board.bottom() + 1).min(area.bottom());
        Rect::new(area.x, y, area.width, area.bottom() - y)
    };
    draw_lines(buffer, panel, panel_lines(app, panel.width));
}

/// The name of a difficulty, in Chinese and English.
const fn level(difficulty: Difficulty) -> (&'static str, &'static str) {
    match difficulty {
        Difficulty::Easy => ("简单", "Easy"),
        Difficulty::Normal => ("普通", "Normal"),
        Difficulty::Hard => ("困难", "Hard"),
        Difficulty::Expert => ("专家", "Expert"),
        Difficulty::Master => ("大师", "Master"),
    }
}

fn title_line(app: &App) -> Line<'static> {
    let (label, name) = match app.details.date {
        Some(date) => (
            app.lang.pick("  每日 ", "  Daily "),
            name_date(date, app.lang),
        ),
        None => {
            let (chinese, english) = level(app.difficulty);
            let name = app.lang.pick(chinese, english).to_owned();
            let label = match app.game.givens().rules() {
                Rules::Diagonal => app.lang.pick("  对角线，难度 ", "  Diagonal, level "),
                Rules::Mini => app.lang.pick("  6×6，难度 ", "  6×6, level "),
                _ => app.lang.pick("  难度 ", "  Level "),
            };
            (label, name)
        }
    };
    let mut line = Line::from(vec![
        app.lang.pick("数独", "Sudoku").bold(),
        label.into(),
        name.cyan(),
    ]);
    if app.notes_mode {
        line.push_span("  ");
        line.push_span(app.lang.pick(" 笔记 ", " Notes ").reversed());
    }
    if let Some(time) = app.details.time {
        line.push_span(format!("  {}", format_time(time)));
    }
    line
}

fn name_date(date: NaiveDate, lang: Lang) -> String {
    match lang {
        Lang::Chinese => format!("{}月{}日", date.month(), date.day()),
        Lang::English => date.format("%b %-d").to_string(),
    }
}

/// Such as 4:05 or 1:02:03.
fn format_time(time: Duration) -> String {
    let seconds = time.as_secs();
    let (hours, minutes, seconds) = (seconds / 3600, seconds / 60 % 60, seconds % 60);
    if hours > 0 {
        format!("{hours}:{minutes:02}:{seconds:02}")
    } else {
        format!("{minutes}:{seconds:02}")
    }
}

fn draw_board(buffer: &mut Buffer, area: Rect, size: Size, app: &App) {
    draw_grid(buffer, area, size);
    let board = app.game.board();
    let conflicts: Vec<_> = board.conflicts().collect();
    let current = board.get(app.cursor);
    let marks = app.hint_marks();
    let is_told = matches!(app.panel, Panel::Hint { told: true, .. });

    for pos in board.rules().cells() {
        let digit = board.get(pos);
        let mut background = Style::new();
        if let Some((units, cells)) = marks {
            if cells.contains(&pos) {
                background = Style::new().bg(Color::Blue).fg(Color::White);
            } else if units.iter().any(|unit| unit.contains(pos)) {
                background = Style::new().bg(Color::DarkGray).fg(Color::White);
            }
        } else if pos == app.cursor {
            background = Style::new().add_modifier(Modifier::REVERSED);
        } else if digit.is_some() && digit == current {
            background = Style::new().bg(Color::Yellow).fg(Color::Black);
        }

        let cell = size.cell_area(pos);
        let cell = Rect::new(area.x + cell.x, area.y + cell.y, cell.width, cell.height);
        buffer.set_style(cell, background);
        if board.rules() == Rules::Diagonal
            && (0..2).any(|index| Unit::Diagonal(index).contains(pos))
        {
            // Digits and notes go on top.
            let dim = Style::new().add_modifier(Modifier::DIM);
            for x in [cell.x, cell.right() - 1] {
                buffer.set_string(x, cell.y + cell.height / 2, "·", dim);
            }
        }

        let Some(digit) = digit else {
            let (kept, removed) = if is_told {
                app.hint_candidates(pos)
            } else {
                (app.game.notes(pos), DigitSet::EMPTY)
            };
            if size.spacing == Spacing::Compact && !is_told && kept.len() > 2 {
                // Side by side, full cells would run together and hide the
                // digits. The panel lists the notes at the cursor.
                let dim = Style::new().add_modifier(Modifier::DIM);
                buffer.set_string(cell.x + 1, cell.y, "…", dim);
            } else {
                draw_notes(buffer, cell, size.spacing, kept, removed);
            }
            continue;
        };
        let wrong = conflicts.contains(&pos) || app.mistakes.contains(&pos);
        let mut style = Style::new().add_modifier(Modifier::BOLD);
        if wrong {
            style = style.fg(Color::Red);
        } else if !app.game.is_given(pos) && background.fg.is_none() {
            style = style.fg(Color::Cyan);
        }
        // Brackets, so that mistakes do not depend on color alone.
        let text = if wrong {
            format!("({digit})")
        } else {
            digit.to_string()
        };
        let x = cell.x + (cell.width - text.len() as u16) / 2;
        buffer.set_string(x, cell.y + cell.height / 2, text, style);
    }
}

fn draw_notes(
    buffer: &mut Buffer,
    cell: Rect,
    spacing: Spacing,
    kept: DigitSet,
    removed: DigitSet,
) {
    let crossed_out = Style::new()
        .fg(Color::White)
        .bg(Color::Red)
        .add_modifier(Modifier::CROSSED_OUT);
    let all = kept.union(removed);
    let style = |digit| {
        if removed.contains(digit) {
            crossed_out
        } else {
            Style::new()
        }
    };

    for (index, digit) in all.iter().enumerate() {
        let index = index as u16;
        let place = u16::from(digit.get() - 1);
        let (x, y) = match spacing {
            Spacing::Large => (place % 3 * 2, place / 3),
            // Not all of them fit. The panel lists the rest.
            Spacing::Compact if index == 2 && all.len() > 3 => {
                buffer.set_string(cell.x + 2, cell.y, "+", Style::new());
                break;
            }
            Spacing::Compact => (index, 0),
        };
        buffer.set_string(cell.x + x, cell.y + y, digit.to_string(), style(digit));
    }
}

/// Draws the lines between cells, heavier around boxes.
fn draw_grid(buffer: &mut Buffer, area: Rect, size: Size) {
    let (width, height) = size.spacing.cell();
    let line_at = |offset: u16, cell: u16, in_box: u16| {
        (0..=size.count).find(|&index| {
            size.spacing.has_line(index, in_box) && size.spacing.line(index, cell, in_box) == offset
        })
    };
    for y in 0..area.height {
        for x in 0..area.width {
            let symbol = match (line_at(x, width, 3), line_at(y, height, size.box_rows)) {
                (None, None) => continue,
                (Some(col), None) if col % 3 == 0 => "┃",
                (Some(_), None) => "│",
                (None, Some(row)) if row % size.box_rows == 0 => "━",
                (None, Some(_)) => "─",
                (Some(col), Some(row)) => junction(size, col, row),
            };
            buffer.set_string(
                area.x + x,
                area.y + y,
                symbol,
                Style::new().fg(Color::Green),
            );
        }
    }
}

const fn junction(size: Size, col: u16, row: u16) -> &'static str {
    let (heavy_col, heavy_row) = (col.is_multiple_of(3), row.is_multiple_of(size.box_rows));
    // The last line counts as the ninth.
    let col = if col == size.count { 9 } else { col };
    let row = if row == size.count { 9 } else { row };
    match (col, row) {
        (0, 0) => "┏",
        (9, 0) => "┓",
        (0, 9) => "┗",
        (9, 9) => "┛",
        (0, _) if heavy_row => "┣",
        (0, _) => "┠",
        (9, _) if heavy_row => "┫",
        (9, _) => "┨",
        (_, 0) if heavy_col => "┳",
        (_, 0) => "┯",
        (_, 9) if heavy_col => "┻",
        (_, 9) => "┷",
        _ if heavy_col && heavy_row => "╋",
        _ if heavy_col => "╂",
        _ if heavy_row => "┿",
        _ => "┼",
    }
}

fn panel_lines(app: &App, width: u16) -> Vec<Line<'static>> {
    let lang = app.lang;
    let mut lines: Vec<Line> = Vec::new();
    match &app.panel {
        Panel::Hint {
            steps,
            index,
            told: false,
        } => {
            let step = &steps[*index];
            lines.push(name_technique(step.technique, lang).bold().into());
            lines.push(Line::default());
            let text = nudge(step, app.game.givens().rules(), lang);
            lines.extend(wrapped(&text, width));
            lines.push(Line::default());
            let enter = lang.pick("回车", "Enter");
            lines.push(key_line(enter, lang.pick("告诉我", "Show me")));
            lines.push(key_line("Esc", lang.pick("自己想想", "Let me try")));
        }
        Panel::Hint { steps, index, .. } => {
            let step = &steps[*index];
            let mut title = Line::from(name_technique(step.technique, lang).bold());
            if steps.len() > 1 {
                let (step, count) = (index + 1, steps.len());
                title.push_span(match lang {
                    Lang::Chinese => format!("  第 {step}/{count} 步"),
                    Lang::English => format!("  Step {step} of {count}"),
                });
            }
            lines.push(title);
            lines.push(Line::default());
            lines.extend(wrapped(
                &explain(step, *index == 0, app.game.givens().rules(), lang),
                width,
            ));
            lines.push(Line::default());
            let next = match step.placement() {
                Some((_, digit)) => format!("{} {digit}", lang.pick("填上", "Fill in")),
                None => lang.pick("下一步", "Next step").to_owned(),
            };
            lines.push(key_line(lang.pick("回车", "Enter"), next));
            lines.push(key_line("Esc", lang.pick("收起", "Close")));
            if !step.removed.is_empty() {
                lines.push(Line::default());
            }
            // Last, as a small window may have no room for them. The board
            // shows them too, except where a compact cell is out of space.
            for (pos, digits) in &step.removed {
                let (row, col) = (pos.row() + 1, pos.col() + 1);
                let digits = name_digits(*digits, lang);
                let line = match lang {
                    Lang::Chinese => format!("排除 {row}行{col}列 的 {digits}"),
                    Lang::English => format!("Not {digits} in row {row}, column {col}"),
                };
                lines.push(line.dim().into());
            }
        }
        Panel::Guide(page) => {
            let shown = guide_page(*page, lang);
            lines.push(
                format!("{} {}/{PAGES}", lang.pick("玩法", "Guide"), page + 1)
                    .dim()
                    .into(),
            );
            lines.push(shown.title.bold().into());
            for paragraph in shown.paragraphs {
                lines.push(Line::default());
                lines.extend(wrapped(paragraph, width));
            }
            lines.push(Line::default());
            let is_last = page + 1 == PAGES;
            lines.push(key_line(
                lang.pick("回车", "Enter"),
                if is_last {
                    lang.pick("回到棋盘", "Back to the board")
                } else {
                    lang.pick("下一页", "Next page")
                },
            ));
            if *page > 0 {
                lines.push(key_line("←", lang.pick("上一页", "Previous page")));
            }
            if !is_last {
                lines.push(key_line("Esc", lang.pick("回到棋盘", "Back to the board")));
            }
        }
        Panel::Stats { stats, streak } => lines = stats_lines(stats, *streak, lang, width),
        Panel::NewGame(rules) => {
            lines.push(lang.pick("开始新游戏", "New game").bold().into());
            lines.push(Line::default());
            lines.push(key_line(
                "d",
                lang.pick("今天的每日一题", "Today's daily puzzle"),
            ));
            let is_daily = app.details.date.is_some();
            if is_daily {
                let back = lang.pick("回到之前那局", "Back to your earlier game");
                lines.push(key_line("b", back));
            }
            lines.push(Line::default());
            let warning = if is_daily {
                lang.pick(
                    "或者选个难度，之前那局会被替换，无法找回：",
                    "Or choose a level. This replaces your earlier game for good:",
                )
            } else {
                lang.pick(
                    "或者选个难度，现在这局会被替换，无法找回：",
                    "Or choose a level. This replaces the current game for good:",
                )
            };
            lines.extend(wrapped(warning, width));
            lines.push(key_line("1", lang.pick("简单", "Easy")));
            lines.push(key_line("2", lang.pick("普通", "Normal")));
            lines.push(key_line("3", lang.pick("困难", "Hard")));
            lines.push(key_line("4", lang.pick("专家", "Expert")));
            lines.push(key_line("5", lang.pick("大师", "Master")));
            lines.push(key_line(
                "x",
                match rules {
                    Rules::Diagonal => lang.pick("对角线数独：开", "Diagonal Sudoku: on"),
                    _ => lang.pick("对角线数独：关", "Diagonal Sudoku: off"),
                },
            ));
            lines.push(key_line(
                "m",
                match rules {
                    Rules::Mini => lang.pick("6×6 迷你数独：开", "Mini 6×6 Sudoku: on"),
                    _ => lang.pick("6×6 迷你数独：关", "Mini 6×6 Sudoku: off"),
                },
            ));
            lines.push(key_line("Esc", lang.pick("继续这局", "Keep playing")));
        }
        Panel::Shared(_) => {
            let title = lang.pick("打开分享的题目", "Open the shared puzzle");
            lines.push(title.bold().into());
            lines.push(Line::default());
            lines.extend(wrapped(
                lang.pick(
                    "你还有一局没做完，打开后会被替换，无法找回。",
                    "This replaces your unfinished game for good.",
                ),
                width,
            ));
            lines.push(Line::default());
            lines.push(key_line(
                lang.pick("回车", "Enter"),
                lang.pick("打开", "Open it"),
            ));
            lines.push(key_line("Esc", lang.pick("继续原来那局", "Keep playing")));
        }
        Panel::Keys => {
            if app.game.is_solved() {
                let news = match app.details.time.map(format_time) {
                    Some(time) => match lang {
                        Lang::Chinese => format!("✓ 全对！用时 {time}"),
                        Lang::English => format!("✓ All correct in {time}!"),
                    },
                    None => lang
                        .pick("✓ 全对！这局完成了", "✓ All correct. Well done!")
                        .to_owned(),
                };
                lines.push(news.green().bold().into());
                lines.push(Line::default());
            }
            if !app.message.is_empty() {
                lines.extend(
                    wrapped(&app.message, width)
                        .into_iter()
                        .map(Stylize::yellow),
                );
                lines.push(Line::default());
            }
            let notes = app.game.notes(app.cursor);
            if !notes.is_empty() {
                lines.push(
                    format!(
                        "{}{}",
                        lang.pick("这格的笔记：", "Notes here: "),
                        name_digits(notes, lang)
                    )
                    .into(),
                );
                lines.push(Line::default());
            }
            lines.push(key_line(
                lang.pick("方向键", "Arrows"),
                lang.pick("移动（或 hjkl、wasd）", "Move (or hjkl, wasd)"),
            ));
            lines.push(key_line("1-9", lang.pick("填数", "Fill in a digit")));
            lines.push(key_line(
                "x",
                lang.pick("擦除（或退格）", "Erase (or Backspace)"),
            ));
            lines.push(key_line("n", lang.pick("切换笔记", "Notes on or off")));
            lines.push(key_line(
                "f",
                lang.pick("填入所有候选", "Note all candidates"),
            ));
            lines.push(key_line("u / r", lang.pick("撤销 / 重做", "Undo / redo")));
            lines.push(key_line("?", lang.pick("提示", "Hint")));
            lines.push(key_line(
                "t",
                lang.pick("玩法和技巧", "Rules and techniques"),
            ));
            lines.push(key_line(
                "g",
                lang.pick("新游戏、每日一题", "New game, daily puzzle"),
            ));
            lines.push(key_line(
                "b",
                lang.pick("战绩和最佳用时", "Best times and streak"),
            ));
            lines.push(key_line(
                "q",
                lang.pick("退出，进度会保存", "Quit (progress is saved)"),
            ));
        }
    }
    lines
}

fn stats_lines(stats: &Stats, streak: u32, lang: Lang, width: u16) -> Vec<Line<'static>> {
    // Padded here, as `format!` counts characters and not their width.
    let row = |name: &str, solved: &str, best: &str| {
        let space =
            |text: &str, width: usize| " ".repeat(width.saturating_sub(Span::raw(text).width()));
        format!(
            "{name}{}{}{solved}{}{best}",
            space(name, 12),
            space(solved, 8),
            space(best, 11)
        )
    };
    let mut lines = vec![
        lang.pick("战绩", "Statistics").bold().into(),
        Line::default(),
        row(
            "",
            lang.pick("完成", "Solved"),
            lang.pick("最佳用时", "Best time"),
        )
        .dim()
        .into(),
    ];
    for category in Category::ALL {
        let (chinese, english) = match category {
            Category::Level(difficulty) => level(difficulty),
            Category::Diagonal => ("对角线数独", "Diagonal"),
            Category::Mini => ("6×6 迷你", "Mini 6×6"),
            Category::Daily => ("每日一题", "Daily puzzle"),
        };
        let tally = stats.tally(category);
        let best = tally.best.map_or_else(|| "–".to_owned(), format_time);
        let name = lang.pick(chinese, english);
        lines.push(row(name, &tally.solved.to_string(), &best).into());
    }
    lines.push(Line::default());
    let longest = stats.longest_streak();
    let days = match lang {
        Lang::Chinese => format!("每日一题连续 {streak} 天，最长 {longest} 天。"),
        Lang::English => format!("Daily puzzles in a row: {streak}. Longest: {longest}."),
    };
    lines.extend(wrapped(&days, width));
    let note = lang.pick(
        "最佳用时只算没用提示的局。",
        "Best times are without hints.",
    );
    lines.extend(wrapped(note, width));
    lines.push(Line::default());
    lines.push(key_line("Esc", lang.pick("回到棋盘", "Back to the board")));
    lines
}

fn key_line(key: &'static str, action: impl Into<String>) -> Line<'static> {
    let padding = 8usize.saturating_sub(Span::raw(key).width());
    Line::from(vec![
        key.cyan(),
        " ".repeat(padding).into(),
        action.into().into(),
    ])
}

fn draw_lines<'a>(buffer: &mut Buffer, area: Rect, lines: impl IntoIterator<Item = Line<'a>>) {
    for (y, line) in (area.y..area.bottom()).zip(lines) {
        buffer.set_line(area.x, y, &line, area.width);
    }
}

fn wrapped(text: &str, width: u16) -> Vec<Line<'static>> {
    wrap(text, width).into_iter().map(Line::from).collect()
}

/// Breaks text at spaces and between Chinese characters, but not before
/// punctuation. The wrapping in ratatui only breaks at spaces, which are rare
/// in Chinese.
fn wrap(text: &str, width: u16) -> Vec<String> {
    let width_of = |c: char| c.width().unwrap_or(0);
    let mut lines = Vec::new();
    let mut line: Vec<char> = Vec::new();
    for c in text.chars() {
        line.push(c);
        let used: usize = line.iter().copied().map(width_of).sum();
        if used <= usize::from(width) || line.len() == 1 {
            continue;
        }
        let can_break = |&at: &usize| {
            let (before, after) = (line[at - 1], line[at]);
            before == ' '
                || after == ' '
                || (width_of(before) == 2 || width_of(after) == 2)
                    && !"，。、：；）”".contains(after)
        };
        let last = line.len() - 1;
        let rest = line.split_off((1..=last).rev().find(can_break).unwrap_or(last));
        lines.push(line.iter().collect::<String>().trim_end().to_owned());
        line = rest.into_iter().skip_while(|&c| c == ' ').collect();
    }
    lines.push(line.into_iter().collect());
    lines
}

#[cfg(test)]
mod tests {
    use ratatui::Terminal;
    use ratatui::backend::TestBackend;
    use ratatui::crossterm::event::{KeyCode, KeyEvent};
    use rsdoku_core::{Digit, Game};

    use super::*;
    use crate::save::Details;

    /// A position whose next placement needs an X-wing.
    const X_WING: &str =
        "..3.9..8.95.4.81...2..63495.7.8.49....29.675...9.........68952.295347861.6...13.9";

    fn app_in(lang: Lang) -> App {
        App::new(
            Game::new(X_WING.parse().unwrap()),
            Details::new_game(),
            lang,
        )
    }

    fn app() -> App {
        app_in(Lang::Chinese)
    }

    fn render(app: &App, width: u16, height: u16) -> Buffer {
        let mut terminal = Terminal::new(TestBackend::new(width, height)).unwrap();
        terminal.draw(|frame| draw(frame, app)).unwrap();
        terminal.backend().buffer().clone()
    }

    /// The text on screen. Wide characters are followed by a filler cell, which
    /// is left out.
    fn text(buffer: &Buffer) -> String {
        let mut text = String::new();
        for y in 0..buffer.area.height {
            let mut x = 0;
            while x < buffer.area.width {
                let symbol = buffer[(x, y)].symbol();
                text.push_str(symbol);
                x += (Span::raw(symbol).width() as u16).max(1);
            }
            text.push('\n');
        }
        text
    }

    #[test]
    fn compact_board() {
        let screen = text(&render(&app(), 80, 24));
        for line in [
            "┏━━━━━━━━━┳━━━━━━━━━┳━━━━━━━━━┓",
            "┃       3 ┃    9    ┃    8    ┃",
            "┃ 9  5    ┃ 4     8 ┃ 1       ┃",
            "┣━━━━━━━━━╋━━━━━━━━━╋━━━━━━━━━┫",
            "┗━━━━━━━━━┻━━━━━━━━━┻━━━━━━━━━┛",
            "难度 困难",
            "退出，进度会保存",
        ] {
            assert!(screen.contains(line), "no {line:?} in\n{screen}");
        }
    }

    #[test]
    fn diagonals_are_marked() {
        let givens = format!("X5{}", ".".repeat(80)).parse().unwrap();
        for (lang, title) in [
            (Lang::Chinese, "对角线，难度"),
            (Lang::English, "Diagonal, level"),
        ] {
            let app = App::new(Game::new(givens), Details::new_game(), lang);
            let screen = text(&render(&app, 80, 24));
            for line in [title, "┃·5·      ┃", "┃   · ·   ┃", "      · ·┃"] {
                assert!(screen.contains(line), "no {line:?} in\n{screen}");
            }
        }
        assert!(!text(&render(&app(), 80, 24)).contains('·'));
    }

    #[test]
    fn mini_boards_have_six_cells() {
        let givens = format!("M{}6", ".".repeat(35)).parse().unwrap();
        for (lang, title) in [(Lang::Chinese, "6×6，难度"), (Lang::English, "6×6, level")] {
            let mut app = App::new(Game::new(givens), Details::new_game(), lang);
            app.cursor = Position::new(0, 0).unwrap();
            let screen = text(&render(&app, 50, 24));
            let empty = "┃         ┃         ┃";
            let board = [
                "┏━━━━━━━━━┳━━━━━━━━━┓",
                empty,
                empty,
                "┣━━━━━━━━━╋━━━━━━━━━┫",
                empty,
                empty,
                "┣━━━━━━━━━╋━━━━━━━━━┫",
                empty,
                "┃         ┃       6 ┃",
                "┗━━━━━━━━━┻━━━━━━━━━┛",
            ];
            let lines: Vec<_> = screen.lines().collect();
            assert!(lines[0].contains(title), "no {title:?} in\n{screen}");
            for (line, expected) in lines[2..].iter().zip(board) {
                assert!(line.contains(expected), "no {expected:?} in\n{screen}");
            }
            let large = text(&render(&app, 80, 30));
            for line in [
                "┏━━━━━┯━━━━━┯━━━━━┳━━━━━┯━━━━━┯━━━━━┓",
                "┠─────┼─────┼─────╂─────┼─────┼─────┨",
                "┣━━━━━┿━━━━━┿━━━━━╋━━━━━┿━━━━━┿━━━━━┫",
                "┗━━━━━┷━━━━━┷━━━━━┻━━━━━┷━━━━━┷━━━━━┛",
            ] {
                assert!(large.contains(line), "no {line:?} in\n{large}");
            }
        }
    }

    #[test]
    fn large_board_shows_notes_in_place() {
        let mut app = app();
        app.cursor = Position::new(0, 0).unwrap();
        for value in [1, 6, 7] {
            let digit = Digit::new(value).unwrap();
            app.game.toggle_note(app.cursor, digit).unwrap();
        }
        let screen = text(&render(&app, 100, 40));
        for line in [
            "┏━━━━━┯━━━━━┯━━━━━┳",
            "┃1    │     │     ┃",
            "┃    6│     │  3  ┃",
            "┃7    │     │     ┃",
            "┠─────┼─────┼─────╂",
            "┣━━━━━┿━━━━━┿━━━━━╋",
        ] {
            assert!(screen.contains(line), "no {line:?} in\n{screen}");
        }
    }

    #[test]
    fn compact_board_abbreviates_long_notes() {
        let mut app = app();
        app.cursor = Position::new(0, 0).unwrap();
        for value in [1, 2, 6, 7] {
            let digit = Digit::new(value).unwrap();
            app.game.toggle_note(app.cursor, digit).unwrap();
        }
        let screen = text(&render(&app, 80, 24));
        assert!(screen.contains("┃ … "), "{screen}");
        assert!(screen.contains("这格的笔记：1、2、6、7"), "{screen}");
    }

    #[test]
    fn conflicts_are_bracketed() {
        let mut app = app();
        let cell = Position::new(0, 0).unwrap();
        app.game.place(cell, Digit::new(3).unwrap()).unwrap();
        let screen = text(&render(&app, 80, 24));
        assert!(screen.contains("┃(3)   (3)┃"), "{screen}");
    }

    #[test]
    fn hints_are_explained_and_marked() {
        let mut app = app();
        app.on_key(KeyEvent::from(KeyCode::Char('?')));
        let buffer = render(&app, 80, 24);
        let screen = text(&buffer);
        assert!(screen.contains("看看 2 在第2行和第4行"), "{screen}");
        assert!(!screen.contains("排除"), "{screen}");
        assert!(buffer.content.iter().all(|cell| cell.bg != Color::Blue));
        app.on_key(KeyEvent::from(KeyCode::Char('?')));
        let buffer = render(&app, 80, 24);
        let screen = text(&buffer);
        assert!(screen.contains("X-Wing  第 1/2 步"), "{screen}");
        assert!(screen.contains("排除 1行9列 的 2"), "{screen}");
        let crossed_out = buffer
            .content
            .iter()
            .filter(|cell| cell.modifier.contains(Modifier::CROSSED_OUT));
        assert_eq!(crossed_out.count(), 4);
    }

    #[test]
    fn long_hints_fit() {
        for (puzzle, chinese, english) in [
            (
                "184..2...5.9.168426.248..15.....4.9149..215..713695284...163....67.481.33.12...68",
                "摩天楼",
                "Skyscraper",
            ),
            (
                "782156943149.....6536942..79516.4.72274.1....86372.4..69...1...318.9....42..63...",
                "XY-Wing",
                "XY-wing",
            ),
            (
                ".872613...21.937683.67.8.1276...2831.18637.4..5381..7.1..386..7675.2.18383.175...",
                "剑鱼",
                "Swordfish",
            ),
            (
                ".71....428.5..3.172..71.8....2.98..1759..143818.5.72969.8..41.55.61...84417......",
                "XYZ-Wing",
                "XYZ-wing",
            ),
            (
                "512....4.9675..3184381...2..25..9.74.942...3..81.5.2961..9...5.25...1.8.8.93.5.6.",
                "唯一矩形",
                "Unique rectangle",
            ),
            (
                "..18....4985462731.24...986..89......96287..3.325.6897.4..2831.21...4..88..1.....",
                "染色法",
                "Simple coloring",
            ),
            (
                "3...8241621456.7....641.2..12.67.3...63.418...4..3516.6.235.9.1.3912......1.9....",
                "XY 链",
                "XY-chain",
            ),
        ] {
            for lang in [Lang::Chinese, Lang::English] {
                let game = Game::new(puzzle.parse().unwrap());
                let mut app = App::new(game, Details::new_game(), lang);
                app.on_key(KeyEvent::from(KeyCode::Char('?')));
                let screen = text(&render(&app, 80, 24));
                let try_it = lang.pick("Esc     自己想想", "Esc     Let me try");
                assert!(screen.contains(try_it), "{screen}");
                app.on_key(KeyEvent::from(KeyCode::Char('?')));
                let screen = text(&render(&app, 80, 24));
                for part in [
                    lang.pick(chinese, english),
                    lang.pick("Esc     收起", "Esc     Close"),
                    lang.pick("排除 ", "Not "),
                ] {
                    assert!(screen.contains(part), "no {part:?} in\n{screen}");
                }
            }
        }
    }

    #[test]
    fn every_page_of_the_guide_fits() {
        for lang in [Lang::Chinese, Lang::English] {
            for (width, height) in [(80, 24), (40, 24)] {
                let mut app = app_in(lang);
                for page in 0..PAGES {
                    app.panel = Panel::Guide(page);
                    let screen = text(&render(&app, width, height));
                    assert!(screen.contains(guide_page(page, lang).title), "{screen}");
                    let back = lang.pick("回到棋盘", "Back to the board");
                    assert!(screen.contains(back), "{screen}");
                }
            }
        }
    }

    #[test]
    fn nothing_is_left_in_chinese_in_english() {
        let is_chinese = |c| ('\u{3000}'..='\u{9fff}').contains(&c) || "，：（）“”".contains(c);
        for keys in [
            "", "n1", "1n2", "g", "t", "?", "??", "??\n", "1?", "1?z", "1",
        ] {
            let mut app = app_in(Lang::English);
            app.cursor = Position::new(0, 0).unwrap();
            for key in keys.chars() {
                let code = match key {
                    '\n' => KeyCode::Enter,
                    key => KeyCode::Char(key),
                };
                app.on_key(KeyEvent::from(code));
            }
            for (width, height) in [(80, 24), (100, 40), (28, 10)] {
                let screen = text(&render(&app, width, height));
                assert!(!screen.contains(is_chinese), "{screen}");
            }
        }
    }

    #[test]
    fn hints_are_explained_in_english() {
        let mut app = app_in(Lang::English);
        app.on_key(KeyEvent::from(KeyCode::Char('?')));
        app.on_key(KeyEvent::from(KeyCode::Char('?')));
        let screen = text(&render(&app, 80, 24));
        assert!(screen.contains("X-wing  Step 1 of 2"), "{screen}");
        assert!(
            screen.contains("In row 2 and row 4, 2 can only go"),
            "{screen}"
        );
        assert!(screen.contains("Not 2 in row 1, column 9"), "{screen}");
    }

    #[test]
    fn the_title_shows_the_day_and_the_time() {
        for (lang, title) in [
            (Lang::Chinese, "数独  每日 1月2日  1:02:03"),
            (Lang::English, "Sudoku  Daily Jan 2  1:02:03"),
        ] {
            let mut app = app_in(lang);
            app.details.time = Some(Duration::from_secs(3723));
            app.details.date = NaiveDate::from_ymd_opt(2026, 1, 2);
            let screen = text(&render(&app, 80, 24));
            assert!(screen.contains(title), "{screen}");
        }
        assert_eq!(format_time(Duration::from_secs(65)), "1:05");
    }

    #[test]
    fn statistics_line_up() {
        let mut stats = Stats::default();
        for (seconds, day) in [(3723, None), (65, NaiveDate::from_ymd_opt(2026, 1, 2))] {
            let details = Details {
                time: Some(Duration::from_secs(seconds)),
                date: day,
                ..Details::default()
            };
            stats.add_win(Rules::Classic, Difficulty::Easy, details);
        }
        for (lang, rows) in [
            (
                Lang::Chinese,
                [
                    "                完成   最佳用时",
                    "简单               1    1:02:03",
                    "普通               0          –",
                    "每日一题           1       1:05",
                    "每日一题连续 1 天，最长 1 天。",
                    "回到棋盘",
                ],
            ),
            (
                Lang::English,
                [
                    "              Solved  Best time",
                    "Easy               1    1:02:03",
                    "Normal             0          –",
                    "Daily puzzle       1       1:05",
                    "Best times are without hints.",
                    "Back to the board",
                ],
            ),
        ] {
            let mut app = app_in(lang);
            app.panel = Panel::Stats { stats, streak: 1 };
            for (width, height) in [(80, 24), (100, 40), (40, 24)] {
                let screen = text(&render(&app, width, height));
                for row in rows {
                    assert!(screen.contains(row), "no {row:?} in\n{screen}");
                }
            }
        }
    }

    #[test]
    fn choices_about_games_fit() {
        for lang in [Lang::Chinese, Lang::English] {
            let mut app = app_in(lang);
            app.details.date = NaiveDate::from_ymd_opt(2026, 12, 25);
            app.on_key(KeyEvent::from(KeyCode::Char('g')));
            let screen = text(&render(&app, 80, 24));
            for line in [
                lang.pick("回到之前那局", "Back to your earlier game"),
                lang.pick("继续这局", "Keep playing"),
            ] {
                assert!(screen.contains(line), "{screen}");
            }
            app.panel = Panel::Shared(Box::new(app.game.clone()));
            let screen = text(&render(&app, 80, 24));
            assert!(screen.contains(lang.pick("继续原来那局", "Keep playing")));
        }
    }

    #[test]
    fn any_window_size_is_safe() {
        for key in ['u', 'g', '?', 't'] {
            let mut app = app();
            app.on_key(KeyEvent::from(KeyCode::Char(key)));
            for width in (1..100).step_by(3) {
                for height in 1..45 {
                    render(&app, width, height);
                }
            }
        }
        let app = app();
        assert!(text(&render(&app, 28, 10)).contains("窗口太小"));
    }

    #[test]
    fn text_wraps_by_width_and_keeps_punctuation_off_line_starts() {
        assert_eq!(wrap("一二三四", 4), ["一二", "三四"]);
        assert_eq!(wrap("一二三，四", 6), ["一二", "三，四"]);
        assert_eq!(wrap("一 二", 2), ["一", "二"]);
        assert_eq!(wrap("一", 1), ["一"]);
        assert_eq!(wrap("one two three", 8), ["one two", "three"]);
        assert_eq!(wrap("one two", 3), ["one", "two"]);
        assert_eq!(wrap("abcdef", 4), ["abcd", "ef"]);
        assert_eq!(wrap("", 4), [""]);
    }
}
