/// A cell position on the 9×9 board.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Position {
    row: u8,
    col: u8,
}

impl Position {
    /// Creates a position from a zero-based row and column, or returns `None`
    /// if either is greater than 8.
    pub const fn new(row: usize, col: usize) -> Option<Self> {
        if row < 9 && col < 9 {
            Some(Self {
                row: row as u8,
                col: col as u8,
            })
        } else {
            None
        }
    }

    /// Creates a position from a row-major index, or returns `None` if it is
    /// greater than 80.
    pub const fn from_index(index: usize) -> Option<Self> {
        Self::new(index / 9, index % 9)
    }

    /// The zero-based row.
    pub const fn row(self) -> usize {
        self.row as usize
    }

    /// The zero-based column.
    pub const fn col(self) -> usize {
        self.col as usize
    }

    /// The zero-based 3×3 box, numbered left to right, top to bottom.
    pub const fn box_index(self) -> usize {
        self.row() / 3 * 3 + self.col() / 3
    }

    /// The row-major index, in `0..81`.
    pub const fn index(self) -> usize {
        self.row() * 9 + self.col()
    }

    /// All positions in row-major order.
    pub fn all() -> impl Iterator<Item = Self> {
        (0..81).filter_map(Self::from_index)
    }

    /// The 20 other cells sharing a row, column or box with this one.
    pub fn peers(self) -> impl Iterator<Item = Self> {
        Self::all().filter(move |&other| {
            other != self
                && (other.row == self.row
                    || other.col == self.col
                    || other.box_index() == self.box_index())
        })
    }
}
