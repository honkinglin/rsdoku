//! Solving the way people do: one explainable step at a time.

use crate::solver::has_unique_solution;
use crate::{Board, Digit, DigitSet, Position, Rules};

/// A way of reasoning about the board, from easiest to hardest.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Technique {
    /// A digit has only one possible cell in a unit.
    HiddenSingle,
    /// A cell has only one possible digit.
    NakedSingle,
    /// All places for a digit in one unit also lie in a second unit, so the
    /// digit can be removed from the rest of the second.
    LockedCandidates,
    /// Two cells of a unit share the same two possible digits, so no other
    /// cell of the unit can hold them.
    NakedPair,
    /// Two digits fit only in the same two cells of a unit, so those cells
    /// can hold nothing else.
    HiddenPair,
    /// Like [`NakedPair`](Self::NakedPair), with three cells and digits.
    NakedTriple,
    /// Like [`HiddenPair`](Self::HiddenPair), with three cells and digits.
    HiddenTriple,
    /// In two rows a digit fits only in the same two columns, so it can be
    /// removed from the rest of those columns; or the same with rows and
    /// columns swapped.
    XWing,
    /// In two rows a digit fits only in two columns, one of which they share.
    /// At least one of the two cells outside that column holds the digit, so
    /// it can be removed from all cells that share a unit with both; or the
    /// same with rows and columns swapped.
    Skyscraper,
    /// A cell has two possible digits. Two other cells each share a unit with
    /// it, and can hold one of those digits or a third. One of the two must
    /// hold the third, so it can be removed from all cells that share a unit
    /// with both.
    XyWing,
    /// Like [`XWing`](Self::XWing), with three rows and three columns.
    Swordfish,
    /// Like [`XyWing`](Self::XyWing), but the first cell can hold the third
    /// digit too. One of the three cells must hold it, so it can be removed
    /// from all cells that share a unit with each of them.
    XyzWing,
    /// Four cells, none of them a clue, form the corners of a rectangle in two
    /// boxes, and three of them can hold only the same two digits. If the fourth held one of those
    /// digits, they could be swapped for a second solution. A puzzle has only
    /// one, so the fourth holds neither.
    UniqueRectangle,
    /// A chain of cells, where each two neighbors are the only places for a
    /// digit in some unit, so that exactly one of the two holds it. With an
    /// even number of cells, one of the ends holds the digit, so it can be
    /// removed from all cells that share a unit with both.
    SimpleColoring,
    /// A chain of cells with two possible digits, each sharing a unit and a
    /// digit with the next. If the first does not hold the digit it shares
    /// with the last, then the last does, so the digit can be removed from all
    /// cells that share a unit with both.
    XyChain,
}

impl Technique {
    /// All techniques, easiest first.
    pub const ALL: [Self; 15] = [
        Self::HiddenSingle,
        Self::NakedSingle,
        Self::LockedCandidates,
        Self::NakedPair,
        Self::HiddenPair,
        Self::NakedTriple,
        Self::HiddenTriple,
        Self::XWing,
        Self::Skyscraper,
        Self::XyWing,
        Self::Swordfish,
        Self::XyzWing,
        Self::UniqueRectangle,
        Self::SimpleColoring,
        Self::XyChain,
    ];
}

/// A row, column, box or diagonal, each numbered from zero.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Unit {
    /// A row, from the top.
    Row(usize),
    /// A column, from the left.
    Col(usize),
    /// A 3×3 box, left to right, then top to bottom.
    Box(usize),
    /// A box of two rows by three columns, left to right, then top to bottom.
    /// Only counts with [`Rules::Mini`](crate::Rules::Mini).
    MiniBox(usize),
    /// A long diagonal: first the one from the top left, then the one from the
    /// top right. Only counts with [`Rules::Diagonal`](crate::Rules::Diagonal).
    Diagonal(usize),
}

impl Unit {
    /// Whether `pos` lies in this unit.
    pub const fn contains(self, pos: Position) -> bool {
        match self {
            Self::Row(row) => pos.row() == row,
            Self::Col(col) => pos.col() == col,
            Self::Box(index) => pos.box_index() == index,
            Self::MiniBox(index) => {
                pos.row() < 6 && pos.col() < 6 && pos.row() / 2 * 2 + pos.col() / 3 == index
            }
            Self::Diagonal(0) => pos.row() == pos.col(),
            Self::Diagonal(_) => pos.row() + pos.col() == 8,
        }
    }

    /// The cells of this unit, in row-major order. Rows and columns have nine,
    /// whether or not the [rules](Rules::has) use them all.
    pub fn cells(self) -> impl Iterator<Item = Position> {
        (0..9).filter_map(move |i| match self {
            Self::Row(row) => Position::new(row, i),
            Self::Col(col) => Position::new(i, col),
            Self::Box(index) => Position::new(index / 3 * 3 + i / 3, index % 3 * 3 + i % 3),
            Self::MiniBox(index) if i < 6 => {
                Position::new(index / 2 * 2 + i / 3, index % 2 * 3 + i % 3)
            }
            Self::MiniBox(_) => None,
            Self::Diagonal(0) => Position::new(i, i),
            Self::Diagonal(_) => Position::new(i, 8 - i),
        })
    }
}

/// One step of reasoning.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Step {
    /// The reasoning used.
    pub technique: Technique,
    /// Where the pattern is. Empty for a naked single, a wing and a chain. For
    /// locked candidates, the unit the digit is confined to, then the unit it
    /// is removed from. For an X-wing or a swordfish, the lines the digit is
    /// confined to, then the lines it is removed from. For a skyscraper, the
    /// two lines the digit is confined to, then the line they share. For a
    /// unique rectangle, its two rows, then its two columns.
    pub units: Vec<Unit>,
    /// The cells that form the pattern. For a skyscraper, the two in the shared
    /// line come first, then the two of which one holds the digit. For an
    /// XY-wing or an XYZ-wing, the cell that shares a unit with both others
    /// comes first. For a unique rectangle, the cell that can hold more than
    /// the two digits comes last. The cells of a chain are in order.
    pub cells: Vec<Position>,
    /// The digits that form the pattern. For a wing or an XY-chain, they
    /// include the one that is ruled out.
    pub digits: DigitSet,
    /// Candidates that the step rules out. Empty for singles, which instead
    /// show that the only digit belongs in the only cell.
    pub removed: Vec<(Position, DigitSet)>,
}

impl Step {
    /// The digit this step places, if it is a single.
    pub fn placement(&self) -> Option<(Position, Digit)> {
        match self.technique {
            Technique::HiddenSingle | Technique::NakedSingle => {
                Some((*self.cells.first()?, self.digits.iter().next()?))
            }
            _ => None,
        }
    }

    /// The digits worth showing in a cell of the pattern, out of those it can
    /// hold before the step. Leaves out the ones that the step rules out.
    pub fn digits_in(&self, pos: Position, candidates: DigitSet) -> DigitSet {
        if !self.cells.contains(&pos) {
            return DigitSet::EMPTY;
        }
        // Its last cell matters for what else it can hold.
        let shown = match self.technique {
            Technique::UniqueRectangle => candidates,
            _ => candidates.intersection(self.digits),
        };
        let removed = self.removed.iter().filter(|&&(cell, _)| cell == pos);
        removed.fold(shown, |left, (_, digits)| {
            left.intersection(digits.complement())
        })
    }

    /// Whether both are the same pattern, regardless of what it rules out.
    fn same_pattern(&self, other: &Self) -> bool {
        self.technique == other.technique
            && self.units == other.units
            && self.cells == other.cells
            && self.digits == other.digits
    }
}

/// Finds the easiest way to place one more digit, or returns `None` if the
/// board is full or needs harder reasoning than [`Technique`] covers.
///
/// The last step places the digit. Any steps before it rule out candidates,
/// and every one of them is needed.
///
/// The digits on the board are taken to be correct, and `givens` to be the
/// puzzle it started from, with exactly one solution.
pub fn next_placement(givens: &Board, board: &Board) -> Option<Vec<Step>> {
    let start = Candidates::new(givens, board);
    let mut state = start.clone();
    let mut steps = Vec::new();
    loop {
        let step = state.easiest_step()?;
        let done = step.placement().is_some();
        state.apply(&step);
        steps.push(step);
        if done {
            break;
        }
    }

    // Drop the detours, latest first, since later steps build on earlier ones.
    for index in (0..steps.len() - 1).rev() {
        let mut shorter = steps.clone();
        shorter.remove(index);
        if let Some(replayed) = start.replay(&shorter) {
            steps = replayed;
        }
    }
    Some(steps)
}

/// The hardest technique needed to solve the board when always using the
/// easiest one available. Returns `None` if the board is already full, or
/// cannot be solved with these techniques.
///
/// A board that can be rated has exactly one solution.
pub fn rate(board: &Board) -> Option<Technique> {
    let mut state = Candidates::new(board, board);
    let mut hardest = None;
    let mut assumes_unique = false;
    while !state.board.is_full() {
        let step = state.easiest_step()?;
        hardest = hardest.max(Some(step.technique));
        assumes_unique |= step.technique == Technique::UniqueRectangle;
        state.apply(&step);
    }
    // A unique rectangle takes for granted what is to be shown here.
    let is_unique = !assumes_unique || has_unique_solution(board);
    hardest.filter(|_| state.board.is_solved() && is_unique)
}

/// A board and the digits still possible in each empty cell.
#[derive(Clone)]
struct Candidates {
    givens: Board,
    board: Board,
    cells: [DigitSet; 81],
}

impl Candidates {
    fn new(givens: &Board, board: &Board) -> Self {
        let mut cells = [DigitSet::EMPTY; 81];
        for pos in Position::all().filter(|&pos| board.get(pos).is_none()) {
            cells[pos.index()] = board.candidates(pos);
        }
        Self {
            givens: *givens,
            board: *board,
            cells,
        }
    }

    fn peers(&self, pos: Position) -> impl Iterator<Item = Position> + use<> {
        self.board.rules().peers(pos)
    }

    const fn get(&self, pos: Position) -> DigitSet {
        self.cells[pos.index()]
    }

    fn apply(&mut self, step: &Step) {
        if let Some((pos, digit)) = step.placement() {
            self.board.set(pos, Some(digit));
            self.cells[pos.index()] = DigitSet::EMPTY;
            for peer in self.peers(pos) {
                self.cells[peer.index()].remove(digit);
            }
        }
        for &(pos, digits) in &step.removed {
            self.cells[pos.index()] = self.get(pos).intersection(digits.complement());
        }
    }

    /// Repeats the same patterns from this state, or returns `None` if one of
    /// them no longer works.
    fn replay(&self, steps: &[Step]) -> Option<Vec<Step>> {
        let mut state = self.clone();
        steps
            .iter()
            .map(|step| {
                let step = state.steps(step.technique).find(|s| s.same_pattern(step))?;
                state.apply(&step);
                Some(step)
            })
            .collect()
    }

    fn easiest_step(&self) -> Option<Step> {
        Technique::ALL
            .into_iter()
            .find_map(|technique| self.steps(technique).next())
    }

    /// Every use of a technique that makes progress.
    fn steps(&self, technique: Technique) -> Box<dyn Iterator<Item = Step> + '_> {
        match technique {
            Technique::HiddenSingle => Box::new(self.hidden_singles()),
            Technique::NakedSingle => Box::new(self.naked_singles()),
            Technique::LockedCandidates => Box::new(self.locked_candidates().into_iter()),
            Technique::NakedPair | Technique::NakedTriple => {
                Box::new(self.naked_subsets(technique).into_iter())
            }
            Technique::HiddenPair | Technique::HiddenTriple => {
                Box::new(self.hidden_subsets(technique).into_iter())
            }
            Technique::XWing | Technique::Swordfish => Box::new(self.fish(technique).into_iter()),
            Technique::Skyscraper => Box::new(self.skyscrapers().into_iter()),
            Technique::XyWing => Box::new(self.xy_wings().into_iter()),
            Technique::XyzWing => Box::new(self.xyz_wings().into_iter()),
            Technique::UniqueRectangle => Box::new(self.unique_rectangles().into_iter()),
            Technique::SimpleColoring => Box::new(self.simple_colorings().into_iter()),
            Technique::XyChain => Box::new(self.xy_chains().into_iter()),
        }
    }

    /// The cells of `unit` that can still hold `digit`.
    fn places(&self, unit: Unit, digit: Digit) -> Vec<Position> {
        unit.cells()
            .filter(|&pos| self.get(pos).contains(digit))
            .collect()
    }

    /// The candidates among `digits` in cells of `units` other than `except`.
    fn removable(
        &self,
        units: &[Unit],
        except: &[Position],
        digits: DigitSet,
    ) -> Vec<(Position, DigitSet)> {
        units
            .iter()
            .flat_map(|unit| unit.cells())
            .filter(|pos| !except.contains(pos))
            .map(|pos| (pos, self.get(pos).intersection(digits)))
            .filter(|(_, digits)| !digits.is_empty())
            .collect()
    }

    fn hidden_singles(&self) -> impl Iterator<Item = Step> + '_ {
        // Boxes first: they are the easiest to scan by eye.
        let is_box = |unit: &Unit| matches!(unit, Unit::Box(_) | Unit::MiniBox(_));
        let rules = self.board.rules();
        let others = rules.units().filter(move |unit| !is_box(unit));
        let units = rules.units().filter(is_box).chain(others);
        units
            .flat_map(|unit| Digit::all().map(move |digit| (unit, digit)))
            .filter_map(|(unit, digit)| {
                let cells = self.places(unit, digit);
                (cells.len() == 1).then(|| Step {
                    technique: Technique::HiddenSingle,
                    units: vec![unit],
                    cells,
                    digits: DigitSet::from_iter([digit]),
                    removed: Vec::new(),
                })
            })
    }

    fn naked_singles(&self) -> impl Iterator<Item = Step> + '_ {
        Position::all()
            .filter(|&pos| self.get(pos).len() == 1)
            .map(|pos| Step {
                technique: Technique::NakedSingle,
                units: Vec::new(),
                cells: vec![pos],
                digits: self.get(pos),
                removed: Vec::new(),
            })
    }

    fn locked_candidates(&self) -> Vec<Step> {
        let mut steps = Vec::new();
        for (from, digit) in self
            .board
            .rules()
            .units()
            .flat_map(|u| Digit::all().map(move |d| (u, d)))
        {
            let cells = self.places(from, digit);
            if cells.is_empty() {
                continue;
            }
            for to in self.board.rules().units().filter(|&to| to != from) {
                if !cells.iter().all(|&pos| to.contains(pos)) {
                    continue;
                }
                let digits = DigitSet::from_iter([digit]);
                let removed = self.removable(&[to], &cells, digits);
                if !removed.is_empty() {
                    steps.push(Step {
                        technique: Technique::LockedCandidates,
                        units: vec![from, to],
                        cells: cells.clone(),
                        digits,
                        removed,
                    });
                }
            }
        }
        steps
    }

    fn naked_subsets(&self, technique: Technique) -> Vec<Step> {
        let size = subset_size(technique);
        let mut steps = Vec::new();
        for unit in self.board.rules().units() {
            let open: Vec<_> = unit
                .cells()
                .filter(|&pos| (1..=size).contains(&self.get(pos).len()))
                .collect();
            for cells in subsets(&open, size) {
                let digits = cells
                    .iter()
                    .fold(DigitSet::EMPTY, |set, &pos| set.union(self.get(pos)));
                if digits.len() != size {
                    continue;
                }
                let removed = self.removable(&[unit], &cells, digits);
                if !removed.is_empty() {
                    steps.push(Step {
                        technique,
                        units: vec![unit],
                        cells,
                        digits,
                        removed,
                    });
                }
            }
        }
        steps
    }

    fn hidden_subsets(&self, technique: Technique) -> Vec<Step> {
        let size = subset_size(technique);
        let mut steps = Vec::new();
        for unit in self.board.rules().units() {
            let open: Vec<_> = Digit::all()
                .filter(|&digit| (1..=size).contains(&self.places(unit, digit).len()))
                .collect();
            for digits in subsets(&open, size) {
                let digits = DigitSet::from_iter(digits);
                let cells: Vec<_> = unit
                    .cells()
                    .filter(|&pos| !self.get(pos).intersection(digits).is_empty())
                    .collect();
                if cells.len() != size {
                    continue;
                }
                let removed: Vec<_> = cells
                    .iter()
                    .map(|&pos| (pos, self.get(pos).intersection(digits.complement())))
                    .filter(|(_, others)| !others.is_empty())
                    .collect();
                if !removed.is_empty() {
                    steps.push(Step {
                        technique,
                        units: vec![unit],
                        cells,
                        digits,
                        removed,
                    });
                }
            }
        }
        steps
    }

    /// X-wings for a size of two, and swordfish for three.
    fn fish(&self, technique: Technique) -> Vec<Step> {
        let size = subset_size(technique);
        let mut steps = Vec::new();
        for (direction, digit) in directions_and_digits() {
            let open: Vec<(usize, Vec<Position>)> = (0..9)
                .map(|index| (index, self.places((direction.line)(index), digit)))
                .filter(|(_, places)| (2..=size).contains(&places.len()))
                .collect();
            for lines in subsets(&open, size) {
                let cells: Vec<_> = lines
                    .iter()
                    .flat_map(|(_, places)| places)
                    .copied()
                    .collect();
                let crossing: Vec<_> = (0..9)
                    .filter(|&index| {
                        cells
                            .iter()
                            .any(|&pos| (direction.cross_index)(pos) == index)
                    })
                    .map(direction.cross)
                    .collect();
                if crossing.len() != size {
                    continue;
                }
                let digits = DigitSet::from_iter([digit]);
                let removed = self.removable(&crossing, &cells, digits);
                if !removed.is_empty() {
                    let lines = lines.iter().map(|&(index, _)| (direction.line)(index));
                    steps.push(Step {
                        technique,
                        units: lines.chain(crossing).collect(),
                        cells,
                        digits,
                        removed,
                    });
                }
            }
        }
        steps
    }

    fn skyscrapers(&self) -> Vec<Step> {
        let mut steps = Vec::new();
        for (direction, digit) in directions_and_digits() {
            let pairs: Vec<(usize, Vec<Position>)> = (0..9)
                .map(|index| (index, self.places((direction.line)(index), digit)))
                .filter(|(_, places)| places.len() == 2)
                .collect();
            for pair in subsets(&pairs, 2) {
                let [(first, a), (second, b)] = pair.as_slice() else {
                    continue;
                };
                for (base_a, roof_a, base_b, roof_b) in [
                    (a[0], a[1], b[0], b[1]),
                    (a[0], a[1], b[1], b[0]),
                    (a[1], a[0], b[0], b[1]),
                    (a[1], a[0], b[1], b[0]),
                ] {
                    let cross = (direction.cross_index)(base_a);
                    if cross != (direction.cross_index)(base_b) {
                        continue;
                    }
                    let digits = DigitSet::from_iter([digit]);
                    let removed = self.removable_from_both(roof_a, roof_b, digits);
                    if !removed.is_empty() {
                        steps.push(Step {
                            technique: Technique::Skyscraper,
                            units: vec![
                                (direction.line)(*first),
                                (direction.line)(*second),
                                (direction.cross)(cross),
                            ],
                            cells: vec![base_a, base_b, roof_a, roof_b],
                            digits,
                            removed,
                        });
                    }
                }
            }
        }
        steps
    }

    fn xy_wings(&self) -> Vec<Step> {
        let mut steps = Vec::new();
        for pivot in Position::all().filter(|&pos| self.get(pos).len() == 2) {
            let pair = self.get(pivot);
            // Cells that share exactly one of the two digits.
            let wings: Vec<_> = self
                .peers(pivot)
                .filter(|&pos| self.get(pos).len() == 2 && self.get(pos).union(pair).len() == 3)
                .collect();
            for (index, &a) in wings.iter().enumerate() {
                for &b in &wings[index + 1..] {
                    let shared = self.get(a).intersection(self.get(b));
                    // The digit must be new, not the one of the pivot that both
                    // of them share with it.
                    if shared.len() != 1 || !shared.intersection(pair).is_empty() {
                        continue;
                    }
                    let removed = self.removable_from_both(a, b, shared);
                    if !removed.is_empty() {
                        steps.push(Step {
                            technique: Technique::XyWing,
                            units: Vec::new(),
                            cells: vec![pivot, a, b],
                            digits: pair.union(shared),
                            removed,
                        });
                    }
                }
            }
        }
        steps
    }

    fn xyz_wings(&self) -> Vec<Step> {
        let mut steps = Vec::new();
        for pivot in Position::all().filter(|&pos| self.get(pos).len() == 3) {
            let digits = self.get(pivot);
            let wings: Vec<_> = self
                .peers(pivot)
                .filter(|&pos| self.get(pos).len() == 2 && self.get(pos).union(digits) == digits)
                .collect();
            for (index, &a) in wings.iter().enumerate() {
                for &b in &wings[index + 1..] {
                    let shared = self.get(a).intersection(self.get(b));
                    if shared.len() != 1 {
                        continue;
                    }
                    let mut removed = self.removable_from_both(a, b, shared);
                    removed.retain(|&(pos, _)| self.peers(pivot).any(|peer| peer == pos));
                    if !removed.is_empty() {
                        steps.push(Step {
                            technique: Technique::XyzWing,
                            units: Vec::new(),
                            cells: vec![pivot, a, b],
                            digits,
                            removed,
                        });
                    }
                }
            }
        }
        steps
    }

    /// Cells that were filled in count too, or filling in one corner would hide
    /// what the rectangle rules out. Only the clues of the puzzle do not.
    fn unique_rectangles(&self) -> Vec<Step> {
        let possible = |pos: Position| match self.board.get(pos) {
            Some(digit) => DigitSet::from_iter([digit]),
            None => self.get(pos),
        };
        let mut steps = Vec::new();
        for last in Position::all().filter(|&pos| !self.get(pos).is_empty()) {
            for beside in Unit::Row(last.row()).cells().filter(|&pos| pos != last) {
                for above in Unit::Col(last.col()).cells().filter(|&pos| pos != last) {
                    // Digits can only be swapped between two boxes.
                    let rules = self.board.rules();
                    let same_box =
                        [beside, above].map(|pos| rules.box_of(pos) == rules.box_of(last));
                    let Some(opposite) = Position::new(above.row(), beside.col()) else {
                        continue;
                    };
                    let others = [beside, above, opposite];
                    // Nor on a diagonal that counts, where the swap would show.
                    let on_diagonal = rules == Rules::Diagonal
                        && [last, beside, above, opposite]
                            .iter()
                            .any(|&pos| (0..2).any(|index| Unit::Diagonal(index).contains(pos)));
                    if on_diagonal
                        || same_box[0] == same_box[1]
                        || others
                            .iter()
                            .any(|&pos| !rules.has(pos) || self.givens.get(pos).is_some())
                    {
                        continue;
                    }
                    let digits = others
                        .iter()
                        .fold(DigitSet::EMPTY, |set, &pos| set.union(possible(pos)));
                    let removed = self.get(last).intersection(digits);
                    if digits.len() != 2 || removed.is_empty() {
                        continue;
                    }
                    steps.push(Step {
                        technique: Technique::UniqueRectangle,
                        units: vec![
                            Unit::Row(last.row()),
                            Unit::Row(above.row()),
                            Unit::Col(last.col()),
                            Unit::Col(beside.col()),
                        ],
                        cells: vec![beside, above, opposite, last],
                        digits,
                        removed: vec![(last, removed)],
                    });
                }
            }
        }
        steps
    }

    /// The shortest chains come first, as they are the easiest to follow.
    fn simple_colorings(&self) -> Vec<Step> {
        let mut steps = Vec::new();
        for digit in Digit::all() {
            let mut links = vec![Vec::new(); 81];
            for unit in self.board.rules().units() {
                if let [a, b] = self.places(unit, digit)[..] {
                    links[a.index()].push(b);
                    links[b.index()].push(a);
                }
            }
            let digits = DigitSet::from_iter([digit]);
            for start in Position::all().filter(|pos| !links[pos.index()].is_empty()) {
                let chains = shortest_chains(start, |&pos| links[pos.index()].clone(), |&pos| pos);
                // Two cells are locked candidates.
                let chains = chains
                    .into_iter()
                    .filter(|c| c.len() >= 4 && c.len() % 2 == 0);
                steps.extend(
                    chains.filter_map(|cells| {
                        self.chain_step(Technique::SimpleColoring, cells, digits)
                    }),
                );
            }
        }
        steps.sort_by_key(|step| step.cells.len());
        steps
    }

    /// The shortest chains come first, as they are the easiest to follow.
    fn xy_chains(&self) -> Vec<Step> {
        let mut steps = Vec::new();
        for start in Position::all().filter(|&pos| self.get(pos).len() == 2) {
            for shared in self.get(start).iter() {
                let digits = DigitSet::from_iter([shared]);
                let left = |pos: Position, digits: DigitSet| {
                    self.get(pos).intersection(digits.complement())
                };
                // Each cell comes with the digit it holds if the first one does
                // not hold the shared digit.
                let next = |&(pos, holds): &(Position, DigitSet)| {
                    self.peers(pos)
                        .filter(|&peer| self.get(peer).len() == 2)
                        .map(|peer| (peer, left(peer, holds)))
                        .filter(|(_, others)| others.len() == 1)
                        .collect()
                };
                let chains = shortest_chains((start, left(start, digits)), next, |link| link.0);
                for chain in chains {
                    // Three cells are an XY-wing, and two a naked pair.
                    if chain.len() >= 4 && chain.last().is_some_and(|link| link.1 == digits) {
                        let cells: Vec<_> = chain.into_iter().map(|(pos, _)| pos).collect();
                        let all = cells
                            .iter()
                            .fold(DigitSet::EMPTY, |set, &pos| set.union(self.get(pos)));
                        let step = self.chain_step(Technique::XyChain, cells, digits);
                        steps.extend(step.map(|step| Step {
                            digits: all,
                            ..step
                        }));
                    }
                }
            }
        }
        steps.sort_by_key(|step| step.cells.len());
        steps
    }

    /// Rules out a digit that one of the ends of a chain must hold.
    fn chain_step(
        &self,
        technique: Technique,
        cells: Vec<Position>,
        digits: DigitSet,
    ) -> Option<Step> {
        let (&first, &last) = (cells.first()?, cells.last()?);
        // Every chain is found from both ends.
        if first.index() > last.index() {
            return None;
        }
        let mut removed = self.removable_from_both(first, last, digits);
        removed.retain(|(pos, _)| !cells.contains(pos));
        (!removed.is_empty()).then_some(Step {
            technique,
            units: Vec::new(),
            cells,
            digits,
            removed,
        })
    }

    /// The candidates among `digits` in cells that share a unit with `a` and
    /// one with `b`.
    fn removable_from_both(
        &self,
        a: Position,
        b: Position,
        digits: DigitSet,
    ) -> Vec<(Position, DigitSet)> {
        self.peers(a)
            .filter(|&pos| pos != b && self.peers(b).any(|peer| peer == pos))
            .map(|pos| (pos, self.get(pos).intersection(digits)))
            .filter(|(_, digits)| !digits.is_empty())
            .collect()
    }
}

/// The shortest chain from `start` to each link that can be reached, without
/// passing through a cell twice.
fn shortest_chains<T: Clone + PartialEq>(
    start: T,
    next: impl Fn(&T) -> Vec<T>,
    cell: impl Fn(&T) -> Position,
) -> Vec<Vec<T>> {
    let mut chains = vec![vec![start]];
    let mut index = 0;
    while let Some(chain) = chains.get(index).cloned() {
        for link in chain.last().map(&next).unwrap_or_default() {
            let is_known = chains.iter().any(|other| other.last() == Some(&link));
            if !is_known && !chain.iter().any(|other| cell(other) == cell(&link)) {
                let mut longer = chain.clone();
                longer.push(link);
                chains.push(longer);
            }
        }
        index += 1;
    }
    chains
}

/// Rows crossed by columns, or columns crossed by rows.
#[derive(Clone, Copy)]
struct Direction {
    line: fn(usize) -> Unit,
    cross: fn(usize) -> Unit,
    /// The index of the crossing line through a cell.
    cross_index: fn(Position) -> usize,
}

fn directions_and_digits() -> impl Iterator<Item = (Direction, Digit)> {
    let rows = Direction {
        line: Unit::Row,
        cross: Unit::Col,
        cross_index: Position::col,
    };
    let cols = Direction {
        line: Unit::Col,
        cross: Unit::Row,
        cross_index: Position::row,
    };
    [rows, cols]
        .into_iter()
        .flat_map(|direction| Digit::all().map(move |digit| (direction, digit)))
}

const fn subset_size(technique: Technique) -> usize {
    match technique {
        Technique::NakedTriple | Technique::HiddenTriple | Technique::Swordfish => 3,
        _ => 2,
    }
}

/// All ways to pick `size` of at most nine items, keeping their order.
fn subsets<T: Clone>(items: &[T], size: usize) -> impl Iterator<Item = Vec<T>> {
    (0u16..1 << items.len())
        .filter(move |mask| mask.count_ones() as usize == size)
        .map(|mask| {
            let picked = items.iter().enumerate().filter(|(i, _)| mask >> i & 1 == 1);
            picked.map(|(_, item)| item.clone()).collect()
        })
}
