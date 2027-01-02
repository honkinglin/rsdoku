//! The state of the screen and what each key does. Does no I/O itself.

use std::time::Duration;

use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
use rsdoku_core::{
    Difficulty, Digit, DigitSet, Game, MoveError, Position, Rules, Step, Unit, next_placement,
};

use crate::guide::PAGES;
use crate::hint::first_look;
use crate::lang::Lang;
use crate::save::Details;
use crate::stats::Stats;

pub struct App {
    pub lang: Lang,
    pub game: Game,
    pub details: Details,
    /// Whether the window is in front, as far as the terminal tells.
    pub focused: bool,
    pub difficulty: Difficulty,
    pub cursor: Position,
    /// Whether digits are written as notes.
    pub notes_mode: bool,
    pub panel: Panel,
    /// Wrong digits pointed out when a hint was asked for.
    pub mistakes: Vec<Position>,
    pub message: String,
}

/// What is shown beside the board.
pub enum Panel {
    Keys,
    /// The rules that a new game would have.
    NewGame(Rules),
    /// Asks whether this shared puzzle should replace the game.
    Shared(Box<Game>),
    /// The page of the guide on display.
    Guide(usize),
    Stats {
        stats: Stats,
        /// Days in a row, as of today.
        streak: u32,
    },
    /// The steps being explained and which one is showing.
    Hint {
        steps: Vec<Step>,
        index: usize,
        /// Whether to explain the step, and not only say where to look.
        told: bool,
    },
}

/// What the caller has to do after a key.
#[derive(Debug, PartialEq, Eq)]
pub enum Action {
    None,
    /// The game changed and should be stored.
    Save,
    /// Call [`App::start`] with a new puzzle.
    NewGame(Rules, Difficulty),
    /// Call [`App::start`] with the daily puzzle.
    Daily,
    /// Call [`App::start`] with the game from before the daily puzzle.
    Back,
    /// Show [`Panel::Stats`].
    Stats,
    Quit,
}

impl App {
    pub fn new(game: Game, details: Details, lang: Lang) -> Self {
        Self {
            lang,
            details,
            focused: true,
            difficulty: Difficulty::of(game.givens()),
            cursor: Position::from_index(40).expect("the center is on the board"),
            notes_mode: false,
            panel: Panel::Keys,
            mistakes: Vec::new(),
            message: String::new(),
            game,
        }
    }

    /// Replaces the game with another one.
    pub fn start(&mut self, game: Game, details: Details) {
        *self = Self::new(game, details, self.lang);
    }

    /// Adds to the time played, unless the clock is paused.
    pub fn tick(&mut self, passed: Duration) {
        let playing = matches!(self.panel, Panel::Keys | Panel::Hint { .. });
        if let Some(time) = &mut self.details.time
            && playing
            && self.focused
            && !self.game.is_solved()
        {
            *time += passed;
        }
    }

    pub fn on_key(&mut self, key: KeyEvent) -> Action {
        self.message.clear();
        self.focused = true;
        if key.modifiers.contains(KeyModifiers::CONTROL) {
            return match key.code {
                KeyCode::Char('c') => Action::Quit,
                KeyCode::Char('z') => self.travel(Game::undo),
                KeyCode::Char('y' | 'r') => self.travel(Game::redo),
                _ => Action::None,
            };
        }
        match self.panel {
            Panel::NewGame(rules) => return self.on_new_game_key(key.code, rules),
            Panel::Shared(_) => return self.on_shared_key(key.code),
            Panel::Guide(page) => return self.on_guide_key(key.code, page),
            Panel::Stats { .. } => {
                if let KeyCode::Esc | KeyCode::Enter | KeyCode::Char('b' | 'q') = key.code {
                    self.panel = Panel::Keys;
                }
                return Action::None;
            }
            Panel::Hint { .. } => match key.code {
                KeyCode::Enter | KeyCode::Char(' ' | '?') => return self.advance_hint(),
                // Any other key puts the hint away and does its usual job.
                _ => self.panel = Panel::Keys,
            },
            Panel::Keys => {}
        }

        match key.code {
            KeyCode::Up | KeyCode::Char('k' | 'w') => self.move_cursor(-1, 0),
            KeyCode::Down | KeyCode::Char('j' | 's') => self.move_cursor(1, 0),
            KeyCode::Left | KeyCode::Char('h' | 'a') => self.move_cursor(0, -1),
            KeyCode::Right | KeyCode::Char('l' | 'd') => self.move_cursor(0, 1),
            KeyCode::Char(c @ '1'..='9') => return self.enter(c),
            KeyCode::Char('0' | 'x') | KeyCode::Backspace | KeyCode::Delete => {
                let result = self.game.erase(self.cursor);
                return self.finish_move(result);
            }
            KeyCode::Char('n') => self.notes_mode = !self.notes_mode,
            KeyCode::Char('f') => {
                self.game.fill_notes();
                return self.finish_move(Ok(()));
            }
            KeyCode::Char('u') => return self.travel(Game::undo),
            KeyCode::Char('r') => return self.travel(Game::redo),
            KeyCode::Char('?') => return self.show_hint(),
            KeyCode::Char('z') if !self.mistakes.is_empty() => return self.undo_mistakes(),
            KeyCode::Char('t') => self.panel = Panel::Guide(0),
            KeyCode::Char('g') => self.panel = Panel::NewGame(self.game.givens().rules()),
            KeyCode::Char('b') => return Action::Stats,
            KeyCode::Char('q') => return Action::Quit,
            _ => {}
        }
        Action::None
    }

    fn on_new_game_key(&mut self, code: KeyCode, rules: Rules) -> Action {
        match code {
            KeyCode::Char('1') => Action::NewGame(rules, Difficulty::Easy),
            KeyCode::Char('2') => Action::NewGame(rules, Difficulty::Normal),
            KeyCode::Char('3') => Action::NewGame(rules, Difficulty::Hard),
            KeyCode::Char('4') => Action::NewGame(rules, Difficulty::Expert),
            KeyCode::Char('5') => Action::NewGame(rules, Difficulty::Master),
            KeyCode::Char(c @ ('x' | 'm')) => {
                let other = if c == 'x' {
                    Rules::Diagonal
                } else {
                    Rules::Mini
                };
                let back = rules == other;
                self.panel = Panel::NewGame(if back { Rules::Classic } else { other });
                Action::None
            }
            KeyCode::Char('d') => Action::Daily,
            KeyCode::Char('b') if self.details.date.is_some() => Action::Back,
            KeyCode::Esc | KeyCode::Char('g' | 'q') => {
                self.panel = Panel::Keys;
                Action::None
            }
            _ => Action::None,
        }
    }

    fn on_shared_key(&mut self, code: KeyCode) -> Action {
        match (code, &self.panel) {
            (KeyCode::Enter, Panel::Shared(shared)) => {
                let game = Game::clone(shared);
                self.start(game, Details::new_game());
                Action::Save
            }
            (KeyCode::Esc | KeyCode::Char('q'), _) => {
                self.panel = Panel::Keys;
                Action::None
            }
            _ => Action::None,
        }
    }

    fn on_guide_key(&mut self, code: KeyCode, page: usize) -> Action {
        self.panel = match code {
            KeyCode::Left | KeyCode::Up | KeyCode::PageUp => Panel::Guide(page.saturating_sub(1)),
            KeyCode::Esc | KeyCode::Char('t' | 'q') => Panel::Keys,
            // Enter goes through all pages and then back to the game.
            KeyCode::Enter | KeyCode::Char(' ') if page + 1 == PAGES => Panel::Keys,
            KeyCode::Enter
            | KeyCode::Char(' ')
            | KeyCode::Right
            | KeyCode::Down
            | KeyCode::PageDown => Panel::Guide((page + 1).min(PAGES - 1)),
            _ => Panel::Guide(page),
        };
        Action::None
    }

    fn move_cursor(&mut self, rows: isize, cols: isize) {
        let last = self.game.givens().rules().size() - 1;
        let row = self.cursor.row().saturating_add_signed(rows).min(last);
        let col = self.cursor.col().saturating_add_signed(cols).min(last);
        self.cursor = Position::new(row, col).unwrap_or(self.cursor);
    }

    fn enter(&mut self, c: char) -> Action {
        let digit = c.to_digit(10).and_then(|value| Digit::new(value as u8));
        let Some(digit) = digit else {
            return Action::None;
        };
        let result = if self.notes_mode {
            self.game.toggle_note(self.cursor, digit)
        } else {
            self.game.place(self.cursor, digit)
        };
        self.finish_move(result)
    }

    fn finish_move(&mut self, result: Result<(), MoveError>) -> Action {
        match result {
            Ok(()) => {
                self.mistakes.clear();
                Action::Save
            }
            Err(error) => {
                let (chinese, english) = match error {
                    MoveError::FilledCell => (
                        "先擦除这个数字，再记笔记",
                        "Erase the digit before adding notes",
                    ),
                    MoveError::OffBoard => (
                        "6×6 数独只用 1 到 6",
                        "6×6 Sudoku takes the digits 1 to 6 only",
                    ),
                    _ => (
                        "这是题目给出的数字，不能改",
                        "This digit is part of the puzzle",
                    ),
                };
                self.message = self.lang.pick(chinese, english).to_owned();
                Action::None
            }
        }
    }

    fn travel(&mut self, step: fn(&mut Game) -> Option<Position>) -> Action {
        self.panel = Panel::Keys;
        let Some(changed) = step(&mut self.game) else {
            return Action::None;
        };
        self.cursor = changed;
        self.finish_move(Ok(()))
    }

    fn show_hint(&mut self) -> Action {
        if self.game.is_solved() {
            return Action::None;
        }
        self.details.hinted = true;
        self.mistakes = self.game.mistakes();
        if !self.mistakes.is_empty() {
            let count = self.mistakes.len();
            self.message = match (self.lang, count) {
                (Lang::Chinese, _) => format!("有 {count} 个数字填错了，先改正括号里的，或按 z 回到出错之前"),
                (Lang::English, 1) => {
                    "The digit in brackets is wrong. Fix it first, or press z to go back to before it."
                        .to_owned()
                },
                (Lang::English, _) => {
                    format!("The {count} digits in brackets are wrong. Fix them first, or press z to go back to before the first one.")
                }
            };
        } else if let Some(steps) = next_placement(self.game.givens(), self.game.board()) {
            self.panel = Panel::Hint {
                steps,
                index: 0,
                told: false,
            };
        } else {
            let message = self.lang.pick(
                "这道题的下一步太难，提示讲不了",
                "The next step is too hard for the hints to explain",
            );
            self.message = message.to_owned();
        }
        Action::Save
    }

    fn undo_mistakes(&mut self) -> Action {
        let count = self.game.undo_mistakes();
        self.message = match (self.lang, count) {
            (Lang::Chinese, _) => format!("撤销了 {count} 步，回到出错之前。按 r 可以找回"),
            (Lang::English, 1) => "Undid 1 move. Press r to get it back.".to_owned(),
            (Lang::English, _) => format!("Undid {count} moves. Press r to get them back."),
        };
        self.finish_move(Ok(()))
    }

    /// Explains the step, shows the next one, or fills in the digit after the last.
    fn advance_hint(&mut self) -> Action {
        let Panel::Hint { steps, index, told } = &mut self.panel else {
            return Action::None;
        };
        if !*told {
            *told = true;
            return Action::None;
        }
        if *index + 1 < steps.len() {
            *index += 1;
            return Action::None;
        }
        let placement = steps[*index].placement();
        self.panel = Panel::Keys;
        let Some((pos, digit)) = placement else {
            return Action::None;
        };
        self.cursor = pos;
        let result = self.game.place(pos, digit);
        self.finish_move(result)
    }

    /// The hint step on display.
    pub fn hint_step(&self) -> Option<&Step> {
        match &self.panel {
            Panel::Hint { steps, index, .. } => steps.get(*index),
            _ => None,
        }
    }

    /// The units and cells to mark for the hint step on display.
    pub fn hint_marks(&self) -> Option<(&[Unit], &[Position])> {
        let step = self.hint_step()?;
        let is_told = matches!(self.panel, Panel::Hint { told: true, .. });
        Some(if is_told {
            (&step.units, &step.cells)
        } else {
            first_look(step)
        })
    }

    /// The candidates at `pos` that the hint step on display is about: those
    /// of its pattern, and those it rules out.
    pub fn hint_candidates(&self, pos: Position) -> (DigitSet, DigitSet) {
        let Panel::Hint {
            steps,
            index,
            told: true,
        } = &self.panel
        else {
            return (DigitSet::EMPTY, DigitSet::EMPTY);
        };
        let step = &steps[*index];
        let removed_by = |step: &Step| {
            let removed = step.removed.iter().find(|(cell, _)| *cell == pos);
            removed.map_or(DigitSet::EMPTY, |&(_, digits)| digits)
        };
        let mut pattern = DigitSet::EMPTY;
        if step.cells.contains(&pos) {
            let gone = steps[..*index]
                .iter()
                .fold(DigitSet::EMPTY, |gone, step| gone.union(removed_by(step)));
            let left = self
                .game
                .board()
                .candidates(pos)
                .intersection(gone.complement());
            pattern = step.digits_in(pos, left);
        }
        (pattern, removed_by(step))
    }
}

#[cfg(test)]
mod tests {
    use rsdoku_core::Puzzle;

    use super::*;

    fn app(difficulty: Difficulty) -> App {
        App::new(
            Game::new(*Puzzle::generate(1, difficulty).givens()),
            Details::new_game(),
            Lang::Chinese,
        )
    }

    fn press(app: &mut App, code: KeyCode) -> Action {
        app.on_key(KeyEvent::from(code))
    }

    fn type_keys(app: &mut App, keys: &str) {
        for c in keys.chars() {
            press(app, KeyCode::Char(c));
        }
    }

    fn go_to_empty_cell(app: &mut App) -> Position {
        let empty = Position::all().find(|&pos| app.game.board().get(pos).is_none());
        app.cursor = empty.unwrap();
        app.cursor
    }

    #[test]
    fn every_set_of_movement_keys_works_and_stops_at_the_edge() {
        let arrows = [KeyCode::Up, KeyCode::Left, KeyCode::Down, KeyCode::Right];
        let vim = ['k', 'h', 'j', 'l'].map(KeyCode::Char);
        let wasd = ['w', 'a', 's', 'd'].map(KeyCode::Char);
        for [up, left, down, right] in [arrows, vim, wasd] {
            let mut app = app(Difficulty::Easy);
            press(&mut app, up);
            press(&mut app, left);
            assert_eq!(app.cursor, Position::new(3, 3).unwrap());
            for _ in 0..9 {
                press(&mut app, down);
                press(&mut app, right);
            }
            assert_eq!(app.cursor, Position::new(8, 8).unwrap());
        }
    }

    #[test]
    fn digits_notes_erase_undo_and_redo() {
        let mut app = app(Difficulty::Easy);
        let cell = go_to_empty_cell(&mut app);
        type_keys(&mut app, "n12n");
        assert_eq!(app.game.notes(cell).len(), 2);
        assert_eq!(press(&mut app, KeyCode::Char('5')), Action::Save);
        assert_eq!(app.game.board().get(cell), Digit::new(5));

        press(&mut app, KeyCode::Down);
        type_keys(&mut app, "u");
        assert_eq!(app.cursor, cell, "undo shows what it changed");
        assert_eq!(app.game.notes(cell).len(), 2);
        type_keys(&mut app, "r");
        assert_eq!(app.game.board().get(cell), Digit::new(5));
        type_keys(&mut app, "x");
        assert_eq!(app.game.board().get(cell), None);
    }

    #[test]
    fn filling_notes_is_one_move() {
        let mut app = app(Difficulty::Easy);
        let cell = go_to_empty_cell(&mut app);
        assert_eq!(press(&mut app, KeyCode::Char('f')), Action::Save);
        assert_eq!(app.game.notes(cell), app.game.board().candidates(cell));
        type_keys(&mut app, "u");
        assert!(!app.game.can_undo());
    }

    #[test]
    fn rejected_moves_say_why() {
        let mut app = app(Difficulty::Easy);
        app.cursor = app.game.givens().filled().next().unwrap().0;
        assert_eq!(press(&mut app, KeyCode::Char('1')), Action::None);
        assert!(app.message.contains("题目"));

        go_to_empty_cell(&mut app);
        type_keys(&mut app, "1n2");
        assert!(app.message.contains("擦除"));
    }

    #[test]
    fn following_hints_wins_an_expert_game() {
        let mut app = app(Difficulty::Expert);
        let mut explained = 0;
        while !app.game.is_solved() {
            press(&mut app, KeyCode::Char('?'));
            assert!(app.hint_step().is_some(), "{}", app.message);
            while app.hint_step().is_some() {
                press(&mut app, KeyCode::Enter);
                explained += 1;
            }
            assert!(explained < 500);
        }
        press(&mut app, KeyCode::Char('?'));
        assert!(app.hint_step().is_none());
    }

    #[test]
    fn hints_point_out_mistakes_first() {
        let mut app = app(Difficulty::Easy);
        let cell = go_to_empty_cell(&mut app);
        for digit in Digit::all() {
            type_keys(&mut app, &digit.to_string());
            if !app.game.mistakes().is_empty() {
                break;
            }
        }
        type_keys(&mut app, "?");
        assert!(app.hint_step().is_none());
        assert_eq!(app.mistakes, [cell]);
        type_keys(&mut app, "x");
        assert!(app.mistakes.is_empty());

        // Or go back to before them.
        app.cursor = cell;
        type_keys(&mut app, "u?");
        assert_eq!(app.mistakes, [cell]);
        type_keys(&mut app, "z");
        assert!(app.mistakes.is_empty() && app.game.mistakes().is_empty());
        assert!(app.message.contains("撤销了"), "{}", app.message);
    }

    #[test]
    fn a_hint_first_only_says_where_to_look() {
        let mut app = app(Difficulty::Easy);
        let before = app.game.save();
        press(&mut app, KeyCode::Char('?'));
        // A hidden single: its box, row or column, but not its cell.
        let (units, cells) = app.hint_marks().unwrap();
        assert_eq!((units.len(), cells.len()), (1, 0));
        press(&mut app, KeyCode::Char('?'));
        assert_eq!(app.hint_marks().unwrap().1.len(), 1);
        assert_eq!(app.game.save(), before);
        assert_eq!(press(&mut app, KeyCode::Char('?')), Action::Save);
        assert_ne!(app.game.save(), before);
    }

    #[test]
    fn a_hint_can_be_put_away() {
        let mut app = app(Difficulty::Easy);
        let before = app.game.save();
        assert!(!app.details.hinted);
        assert_eq!(press(&mut app, KeyCode::Char('?')), Action::Save);
        assert!(app.details.hinted, "even if it is not followed");
        assert_eq!(press(&mut app, KeyCode::Esc), Action::None);
        assert!(app.hint_step().is_none());
        assert_eq!(app.game.save(), before);
    }

    #[test]
    fn the_guide_can_be_read_through_or_left() {
        let mut app = app(Difficulty::Easy);
        let (cursor, before) = (app.cursor, app.game.save());
        type_keys(&mut app, "t5");
        press(&mut app, KeyCode::Left);
        for page in 0..PAGES {
            assert!(matches!(app.panel, Panel::Guide(shown) if shown == page));
            press(&mut app, KeyCode::Enter);
        }
        assert!(matches!(app.panel, Panel::Keys));
        type_keys(&mut app, "tq");
        assert!(matches!(app.panel, Panel::Keys));
        assert_eq!((app.cursor, app.game.save()), (cursor, before));
    }

    #[test]
    fn statistics_can_be_looked_at() {
        let mut app = app(Difficulty::Easy);
        for key in [KeyCode::Esc, KeyCode::Enter, KeyCode::Char('b')] {
            assert_eq!(press(&mut app, KeyCode::Char('b')), Action::Stats);
            app.panel = Panel::Stats {
                stats: Stats::default(),
                streak: 0,
            };
            assert_eq!(press(&mut app, KeyCode::Char('5')), Action::None);
            let before = app.details.time;
            app.tick(Duration::from_secs(1));
            assert_eq!(app.details.time, before, "the clock is paused");
            assert_eq!(press(&mut app, key), Action::None);
            assert!(matches!(app.panel, Panel::Keys));
        }
        assert!(!app.game.can_undo());
    }

    #[test]
    fn a_new_game_needs_a_choice() {
        let mut app = app(Difficulty::Easy);
        type_keys(&mut app, "g");
        assert_eq!(press(&mut app, KeyCode::Char('7')), Action::None);
        assert_eq!(press(&mut app, KeyCode::Esc), Action::None);
        type_keys(&mut app, "g");
        let action = press(&mut app, KeyCode::Char('3'));
        assert_eq!(action, Action::NewGame(Rules::Classic, Difficulty::Hard));

        type_keys(&mut app, "x");
        let action = press(&mut app, KeyCode::Char('1'));
        assert_eq!(action, Action::NewGame(Rules::Diagonal, Difficulty::Easy));
        type_keys(&mut app, "m");
        let action = press(&mut app, KeyCode::Char('2'));
        assert_eq!(action, Action::NewGame(Rules::Mini, Difficulty::Normal));
        type_keys(&mut app, "m");
        let action = press(&mut app, KeyCode::Char('2'));
        assert_eq!(action, Action::NewGame(Rules::Classic, Difficulty::Normal));
    }

    #[test]
    fn small_boards_end_sooner() {
        let game = Game::new(rsdoku_core::Board::empty(Rules::Mini));
        let mut app = App::new(game, Details::new_game(), Lang::English);
        for _ in 0..9 {
            press(&mut app, KeyCode::Down);
            press(&mut app, KeyCode::Right);
        }
        assert_eq!(app.cursor, Position::new(5, 5).unwrap());
        assert_eq!(press(&mut app, KeyCode::Char('7')), Action::None);
        assert!(app.message.contains("1 to 6"));
        assert_eq!(press(&mut app, KeyCode::Char('6')), Action::Save);
    }

    #[test]
    fn the_daily_puzzle_and_the_way_back() {
        let mut app = app(Difficulty::Easy);
        type_keys(&mut app, "g");
        assert_eq!(press(&mut app, KeyCode::Char('b')), Action::None);
        assert_eq!(press(&mut app, KeyCode::Char('d')), Action::Daily);
        app.details.date = chrono::NaiveDate::from_ymd_opt(2026, 1, 2);
        assert_eq!(press(&mut app, KeyCode::Char('b')), Action::Back);
    }

    #[test]
    fn a_shared_puzzle_replaces_the_game_only_if_wanted() {
        let mut app = app(Difficulty::Easy);
        let before = app.game.save();
        let shared = Game::new(*Puzzle::generate(2, Difficulty::Easy).givens());
        app.panel = Panel::Shared(Box::new(shared.clone()));
        assert_eq!(press(&mut app, KeyCode::Char('5')), Action::None);
        assert_eq!(press(&mut app, KeyCode::Esc), Action::None);
        assert_eq!(app.game.save(), before);

        app.panel = Panel::Shared(Box::new(shared.clone()));
        assert_eq!(press(&mut app, KeyCode::Enter), Action::Save);
        assert_eq!(app.game.save(), shared.save());
        assert!(matches!(app.panel, Panel::Keys));
    }

    #[test]
    fn the_clock_runs_only_while_playing() {
        let second = Duration::from_secs(1);
        let mut app = app(Difficulty::Easy);
        let runs = |app: &mut App| {
            let before = app.details.time;
            app.tick(second);
            app.details.time != before
        };
        assert!(runs(&mut app));
        type_keys(&mut app, "?");
        assert!(runs(&mut app));
        for key in ["g", "t"] {
            type_keys(&mut app, key);
            assert!(!runs(&mut app));
            press(&mut app, KeyCode::Esc);
            assert!(runs(&mut app));
        }
        app.focused = false;
        assert!(!runs(&mut app));
        press(&mut app, KeyCode::Up);
        assert!(runs(&mut app));

        for (pos, digit) in rsdoku_core::solve(app.game.givens()).unwrap().filled() {
            let _ = app.game.place(pos, digit);
        }
        assert!(!runs(&mut app));

        app.start(Game::new(*app.game.givens()), Details::default());
        assert!(!runs(&mut app), "an old save has no clock");
    }

    #[test]
    fn quitting() {
        let mut app = app(Difficulty::Easy);
        assert_eq!(press(&mut app, KeyCode::Char('q')), Action::Quit);
        let ctrl_c = KeyEvent::new(KeyCode::Char('c'), KeyModifiers::CONTROL);
        type_keys(&mut app, "g");
        assert_eq!(app.on_key(ctrl_c), Action::Quit);
    }
}
