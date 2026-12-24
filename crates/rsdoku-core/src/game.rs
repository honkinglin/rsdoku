use std::error::Error;
use std::fmt;

use crate::{Board, Digit, DigitSet, Position};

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
