use crate::rng::Rng;
use crate::{Board, Digit, DigitSet, Position};

/// Finds a solution, or returns `None` if there is none. If the board has
/// several solutions, which one is returned is unspecified.
pub fn solve(board: &Board) -> Option<Board> {
    let mut search = Search::new(board, None)?;
    search.run(1);
    search.first
}

/// Counts solutions, stopping once `limit` have been found.
///
/// Sparse boards can have an astronomical number of solutions, so keep `limit`
/// small.
pub fn count_solutions(board: &Board, limit: usize) -> usize {
    Search::new(board, None).map_or(0, |mut search| search.run(limit))
}

/// Whether the board has exactly one solution.
pub fn has_unique_solution(board: &Board) -> bool {
    count_solutions(board, 2) == 1
}

/// Fills an empty board with a random valid solution.
pub(crate) fn random_solution(rng: &mut Rng) -> Board {
    let mut search = Search::new(&Board::EMPTY, Some(rng)).expect("empty board has no conflicts");
    search.run(1);
    search.first.expect("empty board is solvable")
}

/// Backtracking search that fills forced cells first, then branches on a digit
/// with two possible places, then on the cell with the fewest candidates.
struct Search<'a> {
    board: Board,
    rows: [DigitSet; 9],
    cols: [DigitSet; 9],
    boxes: [DigitSet; 9],
    first: Option<Board>,
    /// When present, digits are tried in random order.
    rng: Option<&'a mut Rng>,
}

impl<'a> Search<'a> {
    /// Returns `None` if the board already breaks the rules.
    fn new(board: &Board, rng: Option<&'a mut Rng>) -> Option<Self> {
        let mut search = Self {
            board: Board::EMPTY,
            rows: [DigitSet::EMPTY; 9],
            cols: [DigitSet::EMPTY; 9],
            boxes: [DigitSet::EMPTY; 9],
            first: None,
            rng,
        };
        for (pos, digit) in board.filled() {
            if !search.candidates(pos).contains(digit) {
                return None;
            }
            search.place(pos, digit);
        }
        Some(search)
    }

    fn candidates(&self, pos: Position) -> DigitSet {
        self.rows[pos.row()]
            .union(self.cols[pos.col()])
            .union(self.boxes[pos.box_index()])
            .complement()
    }

    fn place(&mut self, pos: Position, digit: Digit) {
        self.board.set(pos, Some(digit));
        self.rows[pos.row()].insert(digit);
        self.cols[pos.col()].insert(digit);
        self.boxes[pos.box_index()].insert(digit);
    }

    fn unplace(&mut self, pos: Position, digit: Digit) {
        self.board.set(pos, None);
        self.rows[pos.row()].remove(digit);
        self.cols[pos.col()].remove(digit);
        self.boxes[pos.box_index()].remove(digit);
    }

    /// Picks a set of placements of which exactly one must be right, or returns
    /// `None` if the board is full. No placements means a dead end.
    fn next_branch(&self) -> Option<Branch> {
        let mut best: Option<(Position, DigitSet)> = None;
        // Digits that fit in at least one, two and three empty cells of each
        // row, column and box.
        let mut fits = [[DigitSet::EMPTY; 3]; 27];

        for pos in self.empty_cells() {
            let candidates = self.candidates(pos);
            if candidates.len() <= 1 {
                return Some(Branch::on_cell(pos, candidates));
            }
            if best.is_none_or(|(_, set)| candidates.len() < set.len()) {
                best = Some((pos, candidates));
            }
            for unit in units(pos) {
                let [once, twice, thrice] = &mut fits[unit];
                *thrice = thrice.union(twice.intersection(candidates));
                *twice = twice.union(once.intersection(candidates));
                *once = once.union(candidates);
            }
        }
        let (pos, candidates) = best?;

        let used = self.rows.iter().chain(&self.cols).chain(&self.boxes);
        let mut two_places = None;
        for (unit, (used, [once, twice, thrice])) in used.zip(fits).enumerate() {
            if used.union(once) != DigitSet::ALL {
                // Some digit has nowhere left to go.
                return Some(Branch::default());
            }
            if let Some(digit) = once.intersection(twice.complement()).iter().next() {
                return Some(self.branch_on_digit(unit, digit));
            }
            if two_places.is_none() {
                let digit = twice.intersection(thrice.complement()).iter().next();
                two_places = digit.map(|digit| (unit, digit));
            }
        }
        Some(match two_places {
            Some((unit, digit)) => self.branch_on_digit(unit, digit),
            None => Branch::on_cell(pos, candidates),
        })
    }

    /// Branches on where `digit` goes within a row, column or box.
    fn branch_on_digit(&self, unit: usize, digit: Digit) -> Branch {
        let mut branch = Branch::default();
        for pos in self.empty_cells() {
            if units(pos).contains(&unit) && self.candidates(pos).contains(digit) {
                branch.push(pos, digit);
            }
        }
        branch
    }

    fn empty_cells(&self) -> impl Iterator<Item = Position> {
        Position::all().filter(|&pos| self.board.get(pos).is_none())
    }

    /// Returns the number of solutions found, at most `limit`.
    fn run(&mut self, limit: usize) -> usize {
        if limit == 0 {
            return 0;
        }
        let Some(mut branch) = self.next_branch() else {
            self.first.get_or_insert(self.board);
            return 1;
        };
        if let Some(rng) = &mut self.rng {
            rng.shuffle(&mut branch.options[..branch.len]);
        }

        let mut found = 0;
        for (pos, digit) in branch.options.into_iter().flatten() {
            self.place(pos, digit);
            found += self.run(limit - found);
            self.unplace(pos, digit);
            if found >= limit {
                break;
            }
        }
        found
    }
}

/// Alternative placements to try. The first `len` options are filled.
#[derive(Default)]
struct Branch {
    options: [Option<(Position, Digit)>; 9],
    len: usize,
}

impl Branch {
    fn on_cell(pos: Position, candidates: DigitSet) -> Self {
        let mut branch = Self::default();
        for digit in candidates.iter() {
            branch.push(pos, digit);
        }
        branch
    }

    fn push(&mut self, pos: Position, digit: Digit) {
        self.options[self.len] = Some((pos, digit));
        self.len += 1;
    }
}

/// Indices of the row, column and box containing `pos`, with rows numbered from
/// 0, columns from 9 and boxes from 18.
const fn units(pos: Position) -> [usize; 3] {
    [pos.row(), 9 + pos.col(), 18 + pos.box_index()]
}
