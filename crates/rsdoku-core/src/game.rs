use std::error::Error;
use std::fmt;

use crate::{Board, Digit, DigitSet, Position, solve};

/// A game in progress: the board, pencil marks and undo history.
///
/// Digits that break the rules are accepted, as on paper; use
/// [`Board::conflicts`] on [`Game::board`] to highlight them.
#[derive(Clone, Debug)]
pub struct Game {
    givens: Board,
    board: Board,
    notes: [DigitSet; 81],
    undo: Vec<Move>,
    redo: Vec<Move>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Cell {
    digit: Option<Digit>,
    notes: DigitSet,
}

/// Everything that one action of the player changed. Never empty.
type Move = Vec<Change>;

#[derive(Clone, Copy, Debug)]
struct Change {
    pos: Position,
    before: Cell,
    after: Cell,
}

/// Why a move was rejected.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[non_exhaustive]
pub enum MoveError {
    /// The cell is one of the starting clues.
    GivenCell,
    /// Notes can only be made in empty cells.
    FilledCell,
    /// The [rules](crate::Rules) have no such cell or digit.
    OffBoard,
}

impl fmt::Display for MoveError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::GivenCell => "starting clues cannot be changed",
            Self::FilledCell => "notes can only be made in empty cells",
            Self::OffBoard => "the board has no such cell or digit",
        })
    }
}

impl Error for MoveError {}

/// Identifies the save format. Change it if old saves can no longer be read.
const SAVE_VERSION: &str = "rsdoku1";

/// Why a saved game could not be restored.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[non_exhaustive]
pub enum LoadError {
    /// The text is not a save, or comes from an incompatible version.
    UnknownVersion,
    /// The save is damaged.
    Corrupt,
}

impl fmt::Display for LoadError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::UnknownVersion => "not a saved game this version can read",
            Self::Corrupt => "saved game is damaged",
        })
    }
}

impl Error for LoadError {}

/// Parses changes joined by `+`.
fn parse_move(text: &str) -> Option<Vec<(Position, Cell)>> {
    text.split('+').map(parse_change).collect()
}

/// Parses `<index>=<digit>` or `<index>?<notes>`.
fn parse_change(text: &str) -> Option<(Position, Cell)> {
    let parse_digit = |c: char| Digit::new(u8::try_from(c.to_digit(10)?).ok()?);
    let (index, cell) = if let Some((index, digit)) = text.split_once('=') {
        let mut chars = digit.chars();
        let digit = parse_digit(chars.next()?)?;
        if chars.next().is_some() {
            return None;
        }
        let notes = DigitSet::EMPTY;
        let digit = Some(digit);
        (index, Cell { digit, notes })
    } else {
        let (index, notes) = text.split_once('?')?;
        let notes = notes.chars().map(parse_digit).collect::<Option<_>>()?;
        (index, Cell { digit: None, notes })
    };
    Some((Position::from_index(index.parse().ok()?)?, cell))
}

impl Game {
    /// Starts a game from the given clues.
    ///
    /// The clues are not checked. Use
    /// [`has_unique_solution`](crate::has_unique_solution) first if they come
    /// from outside this crate.
    pub const fn new(givens: Board) -> Self {
        Self {
            givens,
            board: givens,
            notes: [DigitSet::EMPTY; 81],
            undo: Vec::new(),
            redo: Vec::new(),
        }
    }

    /// The starting clues.
    pub const fn givens(&self) -> &Board {
        &self.givens
    }

    /// The current board.
    pub const fn board(&self) -> &Board {
        &self.board
    }

    /// The pencil marks at `pos`.
    pub const fn notes(&self, pos: Position) -> DigitSet {
        self.notes[pos.index()]
    }

    /// Whether `pos` holds a starting clue.
    pub const fn is_given(&self, pos: Position) -> bool {
        self.givens.get(pos).is_some()
    }

    /// Whether the board is completely and correctly filled.
    pub fn is_solved(&self) -> bool {
        self.board.is_solved()
    }

    /// The cells filled in with a digit that differs from the solution. Empty
    /// if the clues have no solution.
    pub fn mistakes(&self) -> Vec<Position> {
        let Some(solution) = solve(&self.givens) else {
            return Vec::new();
        };
        let wrong = |&(pos, digit): &(Position, Digit)| solution.get(pos) != Some(digit);
        self.board
            .filled()
            .filter(wrong)
            .map(|(pos, _)| pos)
            .collect()
    }

    /// Writes a digit, replacing any digit or notes in the cell. Also removes
    /// the digit from the notes in the cells that share a row, column, box or
    /// other unit with it.
    pub fn place(&mut self, pos: Position, digit: Digit) -> Result<(), MoveError> {
        let cell = Cell {
            digit: Some(digit),
            notes: DigitSet::EMPTY,
        };
        let mut changes = vec![(pos, cell)];
        for peer in self.board.rules().peers(pos) {
            let mut cell = self.cell(peer);
            if cell.notes.contains(digit) {
                cell.notes.remove(digit);
                changes.push((peer, cell));
            }
        }
        self.apply(changes)
    }

    /// Clears the digit and notes in a cell.
    pub fn erase(&mut self, pos: Position) -> Result<(), MoveError> {
        let cell = Cell {
            digit: None,
            notes: DigitSet::EMPTY,
        };
        self.apply(vec![(pos, cell)])
    }

    /// Adds or removes a pencil mark in an empty cell.
    pub fn toggle_note(&mut self, pos: Position, digit: Digit) -> Result<(), MoveError> {
        let mut cell = self.cell(pos);
        if cell.digit.is_some() && !self.is_given(pos) {
            return Err(MoveError::FilledCell);
        }
        cell.notes.toggle(digit);
        self.apply(vec![(pos, cell)])
    }

    /// Notes every digit that the rules allow in each empty cell without
    /// notes. Cells with notes are left alone, as the player may have ruled
    /// something out there. It is a single move for [`undo`](Self::undo).
    pub fn fill_notes(&mut self) {
        let cells = self.board.rules().cells();
        let changes = cells
            .filter(|&pos| self.board.get(pos).is_none() && self.notes(pos).is_empty())
            .map(|pos| {
                let notes = self.board.candidates(pos);
                (pos, Cell { digit: None, notes })
            })
            .collect();
        self.apply(changes).expect("empty cells are not clues");
    }

    /// Reverts the last move and returns the cell it was about, or `None` if
    /// there is nothing to undo.
    pub fn undo(&mut self) -> Option<Position> {
        let changes = self.undo.pop()?;
        for change in changes.iter().rev() {
            self.write(change.pos, change.before);
        }
        let pos = changes[0].pos;
        self.redo.push(changes);
        Some(pos)
    }

    /// Undoes moves until no [mistakes](Self::mistakes) are left and returns how
    /// many it took. They can be redone.
    pub fn undo_mistakes(&mut self) -> usize {
        let Some(solution) = solve(&self.givens) else {
            return 0;
        };
        let is_wrong = |(pos, digit)| solution.get(pos) != Some(digit);
        let mut count = 0;
        while self.board.filled().any(is_wrong) && self.undo().is_some() {
            count += 1;
        }
        count
    }

    /// Reapplies the last undone move and returns the cell it was about, or
    /// `None` if there is nothing to redo.
    pub fn redo(&mut self) -> Option<Position> {
        let changes = self.redo.pop()?;
        for change in &changes {
            self.write(change.pos, change.after);
        }
        let pos = changes[0].pos;
        self.undo.push(changes);
        Some(pos)
    }

    /// Whether [`undo`](Self::undo) would do anything.
    pub fn can_undo(&self) -> bool {
        !self.undo.is_empty()
    }

    /// Whether [`redo`](Self::redo) would do anything.
    pub fn can_redo(&self) -> bool {
        !self.redo.is_empty()
    }

    /// Serializes the game, including its undo and redo history, to a short
    /// line of ASCII text that [`load`](Self::load) accepts.
    pub fn save(&self) -> String {
        // The clues and every change since are enough to rebuild the rest, so
        // a save cannot contradict itself.
        let mut text = format!("{SAVE_VERSION} {} {}", self.givens, self.redo.len());
        for changes in self.undo.iter().chain(self.redo.iter().rev()) {
            let mut separator = ' ';
            for change in changes {
                let index = change.pos.index();
                match change.after.digit {
                    Some(digit) => text.push_str(&format!("{separator}{index}={digit}")),
                    None => {
                        text.push_str(&format!("{separator}{index}?"));
                        text.extend(change.after.notes.iter().map(|d| d.to_string()));
                    }
                }
                separator = '+';
            }
        }
        text
    }

    /// Restores a game written by [`save`](Self::save).
    pub fn load(text: &str) -> Result<Self, LoadError> {
        let mut parts = text.split_ascii_whitespace();
        if parts.next() != Some(SAVE_VERSION) {
            return Err(LoadError::UnknownVersion);
        }
        let givens = parts.next().and_then(|part| part.parse().ok());
        let undone = parts.next().and_then(|part| part.parse::<usize>().ok());
        let (Some(givens), Some(undone)) = (givens, undone) else {
            return Err(LoadError::Corrupt);
        };

        let mut game = Self::new(givens);
        for part in parts {
            let changes = parse_move(part).ok_or(LoadError::Corrupt)?;
            game.apply(changes).map_err(|_| LoadError::Corrupt)?;
        }
        for _ in 0..undone {
            game.undo().ok_or(LoadError::Corrupt)?;
        }
        Ok(game)
    }

    const fn cell(&self, pos: Position) -> Cell {
        Cell {
            digit: self.board.get(pos),
            notes: self.notes(pos),
        }
    }

    fn write(&mut self, pos: Position, cell: Cell) {
        self.board.set(pos, cell.digit);
        self.notes[pos.index()] = cell.notes;
    }

    /// Performs changes and records them as one move. Those with no effect are
    /// not recorded, so every undo does something visible.
    fn apply(&mut self, changes: Vec<(Position, Cell)>) -> Result<(), MoveError> {
        if changes.iter().any(|&(pos, _)| self.is_given(pos)) {
            return Err(MoveError::GivenCell);
        }
        let rules = self.board.rules();
        let fits = |&(pos, cell): &(Position, Cell)| {
            let digits = DigitSet::from_iter(cell.digit).union(cell.notes);
            rules.has(pos) && digits.union(rules.digits()) == rules.digits()
        };
        if !changes.iter().all(fits) {
            return Err(MoveError::OffBoard);
        }
        let mut effective = Move::new();
        for (pos, after) in changes {
            let before = self.cell(pos);
            if before != after {
                self.write(pos, after);
                effective.push(Change { pos, before, after });
            }
        }
        if !effective.is_empty() {
            self.undo.push(effective);
            self.redo.clear();
        }
        Ok(())
    }
}
