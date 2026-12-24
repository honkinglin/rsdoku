//! Draws the game.

use ratatui::Frame;
use ratatui::buffer::Buffer;
use ratatui::layout::Rect;
use ratatui::style::{Color, Modifier, Style, Stylize};
use ratatui::text::{Line, Span};
use rsdoku_core::{Difficulty, DigitSet, Position};
use unicode_width::UnicodeWidthChar;

use crate::app::{App, Panel};
use crate::guide::PAGES;
use crate::hint::{explain, name_digits, name_technique};

const PANEL_WIDTH: u16 = 34;
const GAP: u16 = 3;

/// The size of the board. Both dimensions include the outer border.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Size {
    /// Lines between all cells, and room for nine notes in each.
    Large,
    /// Lines between boxes only, for ordinary windows.
    Compact,
}

impl Size {
    const fn cell(self) -> (u16, u16) {
        match self {
            Self::Large => (5, 3),
            Self::Compact => (3, 1),
        }
    }

    const fn has_line(self, boundary: u16) -> bool {
        matches!(self, Self::Large) || boundary.is_multiple_of(3)
    }

    /// Where the line before cell `index` is, given the size of a cell.
    const fn line(self, index: u16, cell: u16) -> u16 {
        match self {
            Self::Large => index * (cell + 1),
            Self::Compact => index * cell + index.div_ceil(3),
        }
    }

    const fn board(self) -> (u16, u16) {
        let (width, height) = self.cell();
        (self.line(9, width) + 1, self.line(9, height) + 1)
    }

    /// Where a cell is, relative to the board.
    const fn cell_area(self, pos: Position) -> Rect {
        let (width, height) = self.cell();
        let (row, col) = (pos.row() as u16, pos.col() as u16);
        let (x, y) = match self {
            Self::Large => (self.line(col, width) + 1, self.line(row, height) + 1),
            Self::Compact => (col * width + col / 3 + 1, row * height + row / 3 + 1),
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
    let size = if fits(Size::Large) {
        Size::Large
    } else {
        Size::Compact
    };
    let (width, height) = size.board();
    if area.width < width || area.height < height + 2 {
        let message = format!("窗口太小，至少要 {width}×{} 才放得下棋盘", height + 2);
        let lines = wrap(&message, area.width).into_iter().map(Line::from);
        draw_lines(frame.buffer_mut(), area, lines);
        return;
    }

    let beside = area.width >= width + GAP + PANEL_WIDTH;
    if !beside && matches!(app.panel, Panel::Guide(_)) {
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

fn title_line(app: &App) -> Line<'static> {
    let difficulty = match app.difficulty {
        Difficulty::Easy => "简单",
        Difficulty::Normal => "普通",
        Difficulty::Hard => "困难",
    };
    let mut line = Line::from(vec!["数独".bold(), "  难度 ".into(), difficulty.cyan()]);
    if app.notes_mode {
        line.push_span("  ");
        line.push_span(" 笔记 ".reversed());
    }
    line
}

fn draw_board(buffer: &mut Buffer, area: Rect, size: Size, app: &App) {
    draw_grid(buffer, area, size);
    let board = app.game.board();
    let conflicts: Vec<_> = board.conflicts().collect();
    let current = board.get(app.cursor);
    let step = app.hint_step();

    for pos in Position::all() {
        let digit = board.get(pos);
        let mut background = Style::new();
        if let Some(step) = step {
            if step.cells.contains(&pos) {
                background = Style::new().bg(Color::Blue).fg(Color::White);
            } else if step.units.iter().any(|unit| unit.contains(pos)) {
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

        let Some(digit) = digit else {
            let (kept, removed) = match step {
                Some(_) => app.hint_candidates(pos),
                None => (app.game.notes(pos), DigitSet::EMPTY),
            };
            draw_notes(buffer, cell, size, kept, removed);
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

fn draw_notes(buffer: &mut Buffer, cell: Rect, size: Size, kept: DigitSet, removed: DigitSet) {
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
        let (x, y) = match size {
            Size::Large => (place % 3 * 2, place / 3),
            // Not all of them fit. The panel lists the rest.
            Size::Compact if index == 2 && all.len() > 3 => {
                buffer.set_string(cell.x + 2, cell.y, "+", Style::new());
                break;
            }
            Size::Compact => (index, 0),
        };
        buffer.set_string(cell.x + x, cell.y + y, digit.to_string(), style(digit));
    }
}

/// Draws the lines between cells, heavier around boxes.
fn draw_grid(buffer: &mut Buffer, area: Rect, size: Size) {
    let (width, height) = size.cell();
    let line_at = |offset: u16, cell: u16| {
        (0..=9).find(|&index| size.has_line(index) && size.line(index, cell) == offset)
    };
    for y in 0..area.height {
        for x in 0..area.width {
            let symbol = match (line_at(x, width), line_at(y, height)) {
                (None, None) => continue,
                (Some(col), None) if col % 3 == 0 => "┃",
                (Some(_), None) => "│",
                (None, Some(row)) if row % 3 == 0 => "━",
                (None, Some(_)) => "─",
                (Some(col), Some(row)) => junction(col, row),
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

const fn junction(col: u16, row: u16) -> &'static str {
    let (heavy_col, heavy_row) = (col.is_multiple_of(3), row.is_multiple_of(3));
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
    let mut lines: Vec<Line> = Vec::new();
    match &app.panel {
        Panel::Hint { steps, index } => {
            let step = &steps[*index];
            let mut title = Line::from(name_technique(step.technique).bold());
            if steps.len() > 1 {
                title.push_span(format!("  第 {}/{} 步", index + 1, steps.len()));
            }
            lines.push(title);
            lines.push(Line::default());
            lines.extend(wrapped(&explain(step, *index == 0), width));
            lines.push(Line::default());
            let next = match step.placement() {
                Some((_, digit)) => format!("填上 {digit}"),
                None => "下一步".to_owned(),
            };
            lines.push(key_line("回车", next));
            lines.push(key_line("Esc", "收起"));
            if !step.removed.is_empty() {
                lines.push(Line::default());
            }
            // Last, as a small window may have no room for them. The board
            // shows them too, except where a compact cell is out of space.
            for (pos, digits) in &step.removed {
                let cell = format!("{}行{}列", pos.row() + 1, pos.col() + 1);
                lines.push(
                    format!("排除 {cell} 的 {}", name_digits(*digits))
                        .dim()
                        .into(),
                );
            }
        }
        Panel::Guide(page) => {
            let shown = &PAGES[*page];
            lines.push(format!("玩法 {}/{}", page + 1, PAGES.len()).dim().into());
            lines.push(shown.title.bold().into());
            for paragraph in shown.paragraphs {
                lines.push(Line::default());
                lines.extend(wrapped(paragraph, width));
            }
            lines.push(Line::default());
            let is_last = page + 1 == PAGES.len();
            lines.push(key_line(
                "回车",
                if is_last { "回到棋盘" } else { "下一页" },
            ));
            if *page > 0 {
                lines.push(key_line("←", "上一页"));
            }
            if !is_last {
                lines.push(key_line("Esc", "回到棋盘"));
            }
        }
        Panel::NewGame => {
            lines.push("开始新游戏".bold().into());
            lines.push(Line::default());
            lines.extend(wrapped("现在这局会被替换，无法找回。", width));
            lines.push(Line::default());
            lines.push(key_line("1", "简单"));
            lines.push(key_line("2", "普通"));
            lines.push(key_line("3", "困难"));
            lines.push(key_line("Esc", "继续这局"));
        }
        Panel::Keys => {
            if app.game.is_solved() {
                lines.push("✓ 全对！这局完成了".green().bold().into());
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
                lines.push(format!("这格的笔记：{}", name_digits(notes)).into());
                lines.push(Line::default());
            }
            lines.push(key_line("方向键", "移动（或 hjkl、wasd）"));
            lines.push(key_line("1-9", "填数"));
            lines.push(key_line("x", "擦除（或退格）"));
            lines.push(key_line("n", "切换笔记"));
            lines.push(key_line("u / r", "撤销 / 重做"));
            lines.push(key_line("?", "提示"));
            lines.push(key_line("t", "玩法和技巧"));
            lines.push(key_line("g", "新游戏"));
            lines.push(key_line("q", "退出，进度会保存"));
        }
    }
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

/// Breaks text anywhere, as Chinese allows, except before punctuation. The
/// wrapping in ratatui only breaks at spaces, which are rare in Chinese.
fn wrap(text: &str, width: u16) -> Vec<String> {
    let mut lines = vec![String::new()];
    let mut used = 0;
    for c in text.chars() {
        let char_width = c.width().unwrap_or(0) as u16;
        if used + char_width > width && used > 0 {
            let mut next = String::new();
            if let Some(line) = lines.last_mut()
                && "，。、：".contains(c)
            {
                next.extend(line.pop());
            }
            used = next.chars().filter_map(|c| c.width()).sum::<usize>() as u16;
            lines.push(next);
        }
        if let Some(line) = lines.last_mut()
            && !(line.is_empty() && c == ' ')
        {
            line.push(c);
            used += char_width;
        }
    }
    lines
}

#[cfg(test)]
mod tests {
    use ratatui::Terminal;
    use ratatui::backend::TestBackend;
    use ratatui::crossterm::event::{KeyCode, KeyEvent};
    use rsdoku_core::{Digit, Game};

    use super::*;

    /// A position whose next placement needs an X-wing.
    const X_WING: &str =
        "..3.9..8.95.4.81...2..63495.7.8.49....29.675...9.........68952.295347861.6...13.9";

    fn app() -> App {
        App::new(Game::new(X_WING.parse().unwrap()))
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
        assert!(screen.contains("┃12+"), "{screen}");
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
        assert!(screen.contains("X-Wing  第 1/2 步"), "{screen}");
        assert!(screen.contains("排除 1行9列 的 2"), "{screen}");
        let crossed_out = buffer
            .content
            .iter()
            .filter(|cell| cell.modifier.contains(Modifier::CROSSED_OUT));
        assert_eq!(crossed_out.count(), 4);
    }

    #[test]
    fn every_page_of_the_guide_fits() {
        for (width, height) in [(80, 24), (40, 24)] {
            let mut app = app();
            for (page, shown) in PAGES.iter().enumerate() {
                app.panel = Panel::Guide(page);
                let screen = text(&render(&app, width, height));
                assert!(screen.contains(shown.title), "{screen}");
                assert!(screen.contains("回到棋盘"), "{screen}");
            }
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
    }
}
