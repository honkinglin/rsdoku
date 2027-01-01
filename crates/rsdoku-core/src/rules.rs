use crate::{DigitSet, Position, Unit};

/// Which cells there are, and which of them must not share a digit.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum Rules {
    /// Each row, column and box holds every digit once.
    #[default]
    Classic,
    /// So does each of the two long diagonals. Also known as Sudoku X.
    Diagonal,
    /// A smaller board for a quick game: the digits 1 to 6 in the six rows and
    /// columns at the top left, with boxes of two rows by three columns. The
    /// other cells stay empty.
    Mini,
}

impl Rules {
    /// How many rows and columns there are, and digits to fill them with.
    pub const fn size(self) -> usize {
        match self {
            Self::Mini => 6,
            _ => 9,
        }
    }

    /// The digits that are used.
    pub const fn digits(self) -> DigitSet {
        DigitSet::up_to(self.size())
    }

    /// Whether the board has a cell at `pos`.
    pub const fn has(self, pos: Position) -> bool {
        pos.row() < self.size() && pos.col() < self.size()
    }

    /// The cells of the board, in row-major order.
    pub fn cells(self) -> impl Iterator<Item = Position> {
        Position::all().filter(move |&pos| self.has(pos))
    }

    /// The box that `pos` is in.
    pub const fn box_of(self, pos: Position) -> Unit {
        match self {
            Self::Mini => Unit::MiniBox(pos.row() / 2 * 2 + pos.col() / 3),
            _ => Unit::Box(pos.box_index()),
        }
    }

    /// All units that hold every digit once: rows, columns, boxes, and then
    /// the diagonals if they count.
    pub fn units(self) -> impl Iterator<Item = Unit> {
        let boxes = match self {
            Self::Mini => Unit::MiniBox,
            _ => Unit::Box,
        };
        let diagonals = match self {
            Self::Diagonal => 0..2,
            _ => 0..0,
        };
        let lines = 0..self.size();
        let rows = lines.clone().map(Unit::Row);
        rows.chain(lines.clone().map(Unit::Col))
            .chain(lines.map(boxes))
            .chain(diagonals.map(Unit::Diagonal))
    }

    /// The other cells that share a unit with `pos`, in row-major order.
    pub fn peers(self, pos: Position) -> impl Iterator<Item = Position> {
        self.cells()
            .filter(move |&other| other != pos && self.are_peers(pos, other))
    }

    fn are_peers(self, a: Position, b: Position) -> bool {
        a.row() == b.row()
            || a.col() == b.col()
            || self.box_of(a) == self.box_of(b)
            || self == Self::Diagonal
                && (0..2)
                    .map(Unit::Diagonal)
                    .any(|unit| unit.contains(a) && unit.contains(b))
    }
}
