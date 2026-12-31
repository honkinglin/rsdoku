//! Sudoku rules, solving, puzzle generation and game state.
//!
//! This crate performs no I/O and never reads the clock or system randomness,
//! so it behaves identically on native targets and in WebAssembly.
//!
//! ```
//! use rsdoku_core::{Difficulty, Game, Puzzle, has_unique_solution};
//!
//! let puzzle = Puzzle::generate(42, Difficulty::Normal);
//! assert!(has_unique_solution(puzzle.givens()));
//!
//! let mut game = Game::new(*puzzle.givens());
//! for (pos, digit) in puzzle.solution().filled() {
//!     if !game.is_given(pos) {
//!         game.place(pos, digit)?;
//!     }
//! }
//! assert!(game.is_solved());
//! # Ok::<(), rsdoku_core::MoveError>(())
//! ```

#![warn(missing_docs)]

mod board;
mod digit;
mod game;
mod generator;
mod logic;
mod position;
mod rng;
mod rules;
mod solver;

pub use board::{Board, ParseBoardError};
pub use digit::{Digit, DigitSet};
pub use game::{Game, LoadError, MoveError};
pub use generator::{Difficulty, Puzzle};
pub use logic::{Step, Technique, Unit, next_placement, rate};
pub use position::Position;
pub use rules::Rules;
pub use solver::{count_solutions, has_unique_solution, solve};
