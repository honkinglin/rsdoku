use crate::rng::Rng;
use crate::{Board, Digit, DigitSet, Position, Rules, Unit};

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
pub(crate) fn random_solution(rules: Rules, rng: &mut Rng) -> Board {
    let mut search =
        Search::new(&Board::empty(rules), Some(rng)).expect("empty board has no conflicts");
    search.run(1);
    search.first.expect("empty board is solvable")
}

/// Backtracking search that always branches on the tightest constraint: either
/// the cell with the fewest candidates, or the digit with the fewest places
/// left in some unit.
struct Search<'a> {
    board: Board,
    /// Digits already placed in each unit; see [`index_of`].
    used: [DigitSet; UNITS],
    first: Option<Board>,
    /// When present, branches are tried in random order.
    rng: Option<&'a mut Rng>,
}

impl<'a> Search<'a> {
    /// Returns `None` if the board already breaks the rules.
    fn new(board: &Board, rng: Option<&'a mut Rng>) -> Option<Self> {
        let mut search = Self {
            board: Board::empty(board.rules()),
            used: [DigitSet::EMPTY; UNITS],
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
        units(self.board.rules(), pos)
            .fold(DigitSet::EMPTY, |set, unit| set.union(self.used[unit]))
            .complement()
            .intersection(self.board.rules().digits())
    }

    fn place(&mut self, pos: Position, digit: Digit) {
        self.board.set(pos, Some(digit));
        for unit in units(self.board.rules(), pos) {
            self.used[unit].insert(digit);
        }
    }

    fn unplace(&mut self, pos: Position, digit: Digit) {
        self.board.set(pos, None);
        for unit in units(self.board.rules(), pos) {
            self.used[unit].remove(digit);
        }
    }

    fn empty_cells(&self) -> impl Iterator<Item = Position> {
        let cells = self.board.rules().cells();
        cells.filter(|&pos| self.board.get(pos).is_none())
    }

    /// The placements to try next, exactly one of which is in any given
    /// solution. Empty means a dead end; `None` means the board is full.
    fn next_branch(&self) -> Option<Vec<(Position, Digit)>> {
        let mut best: Option<(Position, DigitSet)> = None;
        // How many cells of each unit can still hold each digit.
        let rules = self.board.rules();
        let mut places = [[0u8; 9]; UNITS];
        for pos in self.empty_cells() {
            let candidates = self.candidates(pos);
            if best.is_none_or(|(_, set)| candidates.len() < set.len()) {
                best = Some((pos, candidates));
                if candidates.len() <= 1 {
                    break;
                }
            }
            for digit in candidates.iter() {
                for unit in units(rules, pos) {
                    places[unit][usize::from(digit.get() - 1)] += 1;
                }
            }
        }

        let (pos, candidates) = best?;
        if candidates.len() > 1 {
            let tightest = rules
                .units()
                .map(index_of)
                .flat_map(|unit| {
                    let missing = self.used[unit].complement().intersection(rules.digits());
                    missing.iter().map(move |digit| (unit, digit))
                })
                .map(|(unit, digit)| (places[unit][usize::from(digit.get() - 1)], unit, digit))
                .min_by_key(|&(count, ..)| count);
            if let Some((count, unit, digit)) = tightest {
                if usize::from(count) < candidates.len() {
                    return Some(
                        self.empty_cells()
                            .filter(|&pos| units(rules, pos).any(|other| other == unit))
                            .filter(|&pos| self.candidates(pos).contains(digit))
                            .map(|pos| (pos, digit))
                            .collect(),
                    );
                }
            }
        }
        Some(candidates.iter().map(|digit| (pos, digit)).collect())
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
            rng.shuffle(&mut branch);
        }

        let mut found = 0;
        for (pos, digit) in branch {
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

/// Rows, columns, boxes and diagonals.
const UNITS: usize = 29;

/// Where a unit is in such a list.
const fn index_of(unit: Unit) -> usize {
    match unit {
        Unit::Row(index) => index,
        Unit::Col(index) => 9 + index,
        Unit::Box(index) | Unit::MiniBox(index) => 18 + index,
        Unit::Diagonal(index) => 27 + index,
    }
}

/// Indices of the units containing `pos`.
fn units(rules: Rules, pos: Position) -> impl Iterator<Item = usize> {
    let diagonals = (0..2)
        .map(Unit::Diagonal)
        .filter(move |unit| rules == Rules::Diagonal && unit.contains(pos));
    [
        Unit::Row(pos.row()),
        Unit::Col(pos.col()),
        rules.box_of(pos),
    ]
    .into_iter()
    .chain(diagonals)
    .map(index_of)
}
