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
    undo: Vec<Change>,
    redo: Vec<Change>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Cell {
    digit: Option<Digit>,
    notes: DigitSet,
}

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
}

impl fmt::Display for MoveError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::GivenCell => "starting clues cannot be changed",
            Self::FilledCell => "notes can only be made in empty cells",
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

    /// Writes a digit, replacing any digit or notes in the cell.
    pub fn place(&mut self, pos: Position, digit: Digit) -> Result<(), MoveError> {
        self.apply(
            pos,
            Cell {
                digit: Some(digit),
                notes: DigitSet::EMPTY,
            },
        )
    }

    /// Clears the digit and notes in a cell.
    pub fn erase(&mut self, pos: Position) -> Result<(), MoveError> {
        self.apply(
            pos,
            Cell {
                digit: None,
                notes: DigitSet::EMPTY,
            },
        )
    }

    /// Adds or removes a pencil mark in an empty cell.
    pub fn toggle_note(&mut self, pos: Position, digit: Digit) -> Result<(), MoveError> {
        let mut cell = self.cell(pos);
        if cell.digit.is_some() && !self.is_given(pos) {
            return Err(MoveError::FilledCell);
        }
        cell.notes.toggle(digit);
        self.apply(pos, cell)
    }

    /// Reverts the last change and returns the affected cell, or `None` if
    /// there is nothing to undo.
    pub fn undo(&mut self) -> Option<Position> {
        let change = self.undo.pop()?;
        self.write(change.pos, change.before);
        self.redo.push(change);
        Some(change.pos)
    }

    /// Reapplies the last undone change and returns the affected cell, or
    /// `None` if there is nothing to redo.
    pub fn redo(&mut self) -> Option<Position> {
        let change = self.redo.pop()?;
        self.write(change.pos, change.after);
        self.undo.push(change);
        Some(change.pos)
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
        for change in self.undo.iter().chain(self.redo.iter().rev()) {
            let index = change.pos.index();
            match change.after.digit {
                Some(digit) => text.push_str(&format!(" {index}={digit}")),
                None => {
                    text.push_str(&format!(" {index}?"));
                    text.extend(change.after.notes.iter().map(|d| d.to_string()));
                }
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
            let (pos, cell) = parse_change(part).ok_or(LoadError::Corrupt)?;
            game.apply(pos, cell).map_err(|_| LoadError::Corrupt)?;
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

    /// Records and performs a change. Changes with no effect are not recorded,
    /// so every undo does something visible.
    fn apply(&mut self, pos: Position, after: Cell) -> Result<(), MoveError> {
        if self.is_given(pos) {
            return Err(MoveError::GivenCell);
        }
        let before = self.cell(pos);
        if before != after {
            self.write(pos, after);
            self.undo.push(Change { pos, before, after });
            self.redo.clear();
        }
        Ok(())
    }
}
