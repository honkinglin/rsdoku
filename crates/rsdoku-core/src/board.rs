use std::error::Error;
use std::fmt;
use std::str::FromStr;

use crate::{Digit, DigitSet, Position, Rules};

/// A 9×9 grid of optional digits, and the rules they are to follow. It may be
/// incomplete or break the rules; see [`Board::conflicts`].
///
/// Parses from and prints as 81 characters in row-major order. `.` and `0`
/// both parse as empty, and whitespace is ignored. An `X` before them stands
/// for [`Rules::Diagonal`], and an `M` for [`Rules::Mini`], which has 36.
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
        self.rules.cells().all(|pos| self.get(pos).is_some())
    }

    /// Whether the board is full and breaks no rules.
    pub fn is_solved(&self) -> bool {
        self.is_full() && self.conflicts().next().is_none()
    }

    /// The digits not used by any peer of `pos`. The digit at `pos` itself is
    /// ignored. There are none if the [rules](Rules::has) have no such cell.
    pub fn candidates(&self, pos: Position) -> DigitSet {
        if !self.rules.has(pos) {
            return DigitSet::EMPTY;
        }
        self.rules
            .peers(pos)
            .filter_map(|peer| self.get(peer))
            .collect::<DigitSet>()
            .complement()
            .intersection(self.rules.digits())
    }

    /// Every cell whose digit is repeated in a row, column, box or, if
    /// they count, diagonal, or is not used with these rules.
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
        match self.rules {
            Rules::Classic => {}
            Rules::Diagonal => f.write_str("X")?,
            Rules::Mini => f.write_str("M")?,
        }
        for pos in self.rules.cells() {
            match self.get(pos) {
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
    /// or an `X` or `M` that is not at the start.
    InvalidCharacter(char),
    /// The input does not describe exactly 81 cells, or 36 after an `M`. Holds
    /// the number found.
    WrongLength(usize),
}

impl fmt::Display for ParseBoardError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidCharacter(c) => write!(f, "invalid character {c:?} in board"),
            Self::WrongLength(n) => write!(f, "expected 81 cells, or 36 after an M, found {n}"),
        }
    }
}

impl Error for ParseBoardError {}

impl FromStr for Board {
    type Err = ParseBoardError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let mut chars = s.chars().filter(|c| !c.is_whitespace()).peekable();
        let rules = match chars.next_if(|c| matches!(c, 'X' | 'M')) {
            Some('X') => Rules::Diagonal,
            Some(_) => Rules::Mini,
            None => Rules::Classic,
        };
        let mut board = Self::empty(rules);
        let mut cells = rules.cells();
        let mut count = 0;
        for c in chars {
            let cell = match c {
                '.' | '0' => None,
                '1'..='9' => Digit::new(c as u8 - b'0'),
                _ => return Err(ParseBoardError::InvalidCharacter(c)),
            };
            if let Some(pos) = cells.next() {
                board.set(pos, cell);
            }
            count += 1;
        }
        if count == rules.size() * rules.size() {
            Ok(board)
        } else {
            Err(ParseBoardError::WrongLength(count))
        }
    }
}
