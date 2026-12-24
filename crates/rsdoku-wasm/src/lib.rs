//! JavaScript bindings for `rsdoku-core`. This crate only converts types; the
//! rules of the game live in the core.
//!
//! Cells are row-major indices in `0..81`. An empty cell is digit 0.

use rsdoku_core as core;
use rsdoku_core::{Digit, Position};
use wasm_bindgen::prelude::*;

/// How many clues a new puzzle starts with.
#[wasm_bindgen]
#[derive(Clone, Copy)]
pub enum Difficulty {
    Easy,
    Normal,
    Hard,
}

impl From<Difficulty> for core::Difficulty {
    fn from(difficulty: Difficulty) -> Self {
        match difficulty {
            Difficulty::Easy => Self::Easy,
            Difficulty::Normal => Self::Normal,
            Difficulty::Hard => Self::Hard,
        }
    }
}

/// What happened to a move.
#[wasm_bindgen]
pub enum MoveResult {
    Ok,
    /// Rejected: the cell is a starting clue.
    GivenCell,
    /// Rejected: notes can only be made in empty cells.
    FilledCell,
}

/// A game in progress.
#[wasm_bindgen]
pub struct Game(core::Game);

#[wasm_bindgen]
impl Game {
    /// Starts a new puzzle. The same seed always gives the same puzzle.
    pub fn generate(seed: u64, difficulty: Difficulty) -> Self {
        let puzzle = core::Puzzle::generate(seed, difficulty.into());
        Self(core::Game::new(*puzzle.givens()))
    }

    /// Restores a game from `save()`. Throws if the text is not a valid save.
    pub fn load(text: &str) -> Result<Self, JsError> {
        Ok(Self(core::Game::load(text)?))
    }

    /// Serializes the game and its history to text.
    pub fn save(&self) -> String {
        self.0.save()
    }

    /// The digit in each cell, or 0.
    pub fn digits(&self) -> Vec<u8> {
        Position::all()
            .map(|pos| self.0.board().get(pos).map_or(0, Digit::get))
            .collect()
    }

    /// The notes in each cell, with bit `d - 1` set for digit `d`.
    pub fn notes(&self) -> Vec<u16> {
        Position::all()
            .map(|pos| {
                let digits = self.0.notes(pos).iter();
                digits.fold(0, |bits, digit| bits | 1 << (digit.get() - 1))
            })
            .collect()
    }

    /// The cells whose digit is repeated in their row, column or box.
    pub fn conflicts(&self) -> Vec<u8> {
        let conflicts = self.0.board().conflicts();
        conflicts.map(|pos| pos.index() as u8).collect()
    }

    #[wasm_bindgen(js_name = isGiven)]
    pub fn is_given(&self, cell: usize) -> Result<bool, JsError> {
        Ok(self.0.is_given(position(cell)?))
    }

    #[wasm_bindgen(js_name = isSolved)]
    pub fn is_solved(&self) -> bool {
        self.0.is_solved()
    }

    pub fn place(&mut self, cell: usize, value: u8) -> Result<MoveResult, JsError> {
        Ok(self.0.place(position(cell)?, digit(value)?).into())
    }

    pub fn erase(&mut self, cell: usize) -> Result<MoveResult, JsError> {
        Ok(self.0.erase(position(cell)?).into())
    }

    #[wasm_bindgen(js_name = toggleNote)]
    pub fn toggle_note(&mut self, cell: usize, value: u8) -> Result<MoveResult, JsError> {
        Ok(self.0.toggle_note(position(cell)?, digit(value)?).into())
    }

    /// Returns the cell that changed, if any.
    pub fn undo(&mut self) -> Option<usize> {
        self.0.undo().map(Position::index)
    }

    /// Returns the cell that changed, if any.
    pub fn redo(&mut self) -> Option<usize> {
        self.0.redo().map(Position::index)
    }

    #[wasm_bindgen(js_name = canUndo)]
    pub fn can_undo(&self) -> bool {
        self.0.can_undo()
    }

    #[wasm_bindgen(js_name = canRedo)]
    pub fn can_redo(&self) -> bool {
        self.0.can_redo()
    }
}

impl From<Result<(), core::MoveError>> for MoveResult {
    fn from(result: Result<(), core::MoveError>) -> Self {
        match result {
            Ok(()) => Self::Ok,
            Err(core::MoveError::FilledCell) => Self::FilledCell,
            // `MoveError` is non-exhaustive, so a wildcard is required.
            Err(_) => Self::GivenCell,
        }
    }
}

fn position(cell: usize) -> Result<Position, JsError> {
    Position::from_index(cell).ok_or_else(|| JsError::new("cell must be in 0..81"))
}

fn digit(value: u8) -> Result<Digit, JsError> {
    Digit::new(value).ok_or_else(|| JsError::new("digit must be in 1..=9"))
}
