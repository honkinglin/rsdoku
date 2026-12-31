use crate::{Position, Unit};

/// Which cells must not share a digit.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum Rules {
    /// Each row, column and box holds every digit once.
    #[default]
    Classic,
    /// So does each of the two long diagonals. Also known as Sudoku X.
    Diagonal,
}

impl Rules {
    /// All units that hold every digit once: rows, columns, boxes, and then
    /// the diagonals if they count.
    pub fn units(self) -> impl Iterator<Item = Unit> {
        let rows = (0..9).map(Unit::Row);
        let diagonals = match self {
            Self::Classic => 0..0,
            Self::Diagonal => 0..2,
        };
        rows.chain((0..9).map(Unit::Col))
            .chain((0..9).map(Unit::Box))
            .chain(diagonals.map(Unit::Diagonal))
    }

    /// The other cells that share a unit with `pos`, in row-major order.
    pub fn peers(self, pos: Position) -> impl Iterator<Item = Position> {
        Position::all().filter(move |&other| other != pos && self.are_peers(pos, other))
    }

    fn are_peers(self, a: Position, b: Position) -> bool {
        a.row() == b.row()
            || a.col() == b.col()
            || a.box_index() == b.box_index()
            || self == Self::Diagonal
                && (0..2)
                    .map(Unit::Diagonal)
                    .any(|unit| unit.contains(a) && unit.contains(b))
    }
}
