use std::error::Error;
use std::fmt;
use std::str::FromStr;

use crate::{Digit, DigitSet, Position, Rules};

/// A 9×9 grid of optional digits, and the rules they are to follow. It may be
/// incomplete or break the rules; see [`Board::conflicts`].
///
/// Parses from and prints as 81 characters in row-major order. `.` and `0`
/// both parse as empty, and whitespace is ignored. An `X` before them stands
/// for [`Rules::Diagonal`].
#[derive(Clone, Copy, PartialEq, Eq, Hash)]
pub struct Board {
    cells: [Option<Digit>; 81],
    rules: Rules,
}

impl Board {
    /// A board with no digits and the classic rules.
    pub const EMPTY: Self = Self::empty(Rules::Classic);

    /// A board with no digits.
    pub const fn empty(rules: Rules) -> Self {
        let cells = [None; 81];
        Self { cells, rules }
    }

    /// The rules that the digits are to follow.
    pub const fn rules(&self) -> Rules {
        self.rules
    }

    /// The digit at `pos`, if any.
    pub const fn get(&self, pos: Position) -> Option<Digit> {
        self.cells[pos.index()]
    }

    /// Sets or clears the cell at `pos`.
    pub fn set(&mut self, pos: Position, digit: Option<Digit>) {
        self.cells[pos.index()] = digit;
    }

    /// Iterates over the filled cells in row-major order.
    pub fn filled(&self) -> impl Iterator<Item = (Position, Digit)> {
        Position::all().filter_map(|pos| Some((pos, self.get(pos)?)))
    }

    /// Whether every cell has a digit, whether or not the digits are correct.
    pub fn is_full(&self) -> bool {
        self.cells.iter().all(Option::is_some)
    }

    /// Whether the board is full and breaks no rules.
    pub fn is_solved(&self) -> bool {
        self.is_full() && self.conflicts().next().is_none()
    }

    /// The digits not used by any peer of `pos`. The digit at `pos` itself is
    /// ignored.
    pub fn candidates(&self, pos: Position) -> DigitSet {
        self.rules
            .peers(pos)
            .filter_map(|peer| self.get(peer))
            .collect::<DigitSet>()
            .complement()
    }

    /// Every cell whose digit is repeated in a row, column, box or, if
    /// they count, diagonal.
    pub fn conflicts(&self) -> impl Iterator<Item = Position> {
        self.filled()
            .filter(|&(pos, digit)| !self.candidates(pos).contains(digit))
            .map(|(pos, _)| pos)
    }
}

impl Default for Board {
    fn default() -> Self {
        Self::EMPTY
    }
}

impl fmt::Display for Board {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.rules == Rules::Diagonal {
            f.write_str("X")?;
        }
        for cell in self.cells {
            match cell {
                Some(digit) => write!(f, "{digit}")?,
                None => f.write_str(".")?,
            }
        }
        Ok(())
    }
}

impl fmt::Debug for Board {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "Board({self})")
    }
}

/// Why a string could not be parsed as a [`Board`].
#[derive(Clone, Debug, PartialEq, Eq)]
#[non_exhaustive]
pub enum ParseBoardError {
    /// The input contains a character other than a digit, `.` or whitespace,
    /// or an `X` that is not at the start.
    InvalidCharacter(char),
    /// The input does not describe exactly 81 cells. Holds the number found.
    WrongLength(usize),
}

impl fmt::Display for ParseBoardError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidCharacter(c) => write!(f, "invalid character {c:?} in board"),
            Self::WrongLength(n) => write!(f, "expected 81 cells, found {n}"),
        }
    }
}

impl Error for ParseBoardError {}

impl FromStr for Board {
    type Err = ParseBoardError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let mut board = Self::EMPTY;
        let mut count = 0;
        let mut chars = s.chars().filter(|c| !c.is_whitespace()).peekable();
        if chars.next_if(|c| *c == 'X').is_some() {
            board.rules = Rules::Diagonal;
        }
        for c in chars {
            let cell = match c {
                '.' | '0' => None,
                '1'..='9' => Digit::new(c as u8 - b'0'),
                _ => return Err(ParseBoardError::InvalidCharacter(c)),
            };
            if let Some(slot) = board.cells.get_mut(count) {
                *slot = cell;
            }
            count += 1;
        }
        if count == 81 {
            Ok(board)
        } else {
            Err(ParseBoardError::WrongLength(count))
        }
    }
}
