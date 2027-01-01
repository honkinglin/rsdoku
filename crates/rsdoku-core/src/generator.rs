use std::ops::RangeInclusive;

use crate::rng::Rng;
use crate::solver::{has_unique_solution, random_solution, solve};
use crate::{Board, Position, Rules, Technique, rate};

/// How hard a generated puzzle is, by the reasoning it takes to solve.
///
/// The clue counts are those of [classic](Rules::Classic) puzzles; see
/// [`clues`](Self::clues) for others.
///
/// No puzzle needs guessing: [`next_placement`](crate::next_placement) can
/// explain every move.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Difficulty {
    /// Needs only hidden singles. 40 clues.
    Easy,
    /// Also needs naked singles. 32 clues.
    Normal,
    /// Also needs locked candidates, pairs, triples or an X-wing. 28 clues.
    Hard,
    /// Also needs a skyscraper, an XY-wing or a swordfish. 26 clues.
    Expert,
    /// Also needs an XYZ-wing, a unique rectangle or a chain. 25 clues.
    Master,
}

impl Difficulty {
    /// All difficulties, easiest first.
    pub const ALL: [Self; 5] = [
        Self::Easy,
        Self::Normal,
        Self::Hard,
        Self::Expert,
        Self::Master,
    ];

    /// The exact number of clues in puzzles of this difficulty.
    pub const fn clues(self, rules: Rules) -> usize {
        match (rules, self) {
            (Rules::Classic, Self::Easy) => 40,
            (Rules::Classic, Self::Normal) => 32,
            (Rules::Classic, Self::Hard) => 28,
            (Rules::Classic, Self::Expert) => 26,
            (Rules::Classic, Self::Master) => 25,
            // The diagonals give a lot away, so with as many clues it would
            // take long to find a puzzle that needs more than hidden singles.
            (Rules::Diagonal, Self::Easy) => 36,
            (Rules::Diagonal, Self::Normal) => 26,
            (Rules::Diagonal, Self::Hard) => 26,
            (Rules::Diagonal, Self::Expert) => 25,
            (Rules::Diagonal, Self::Master) => 24,
            (Rules::Mini, Self::Easy) => 18,
            // With more clues, hardly any needs more than hidden singles.
            (Rules::Mini, _) => 10,
        }
    }

    /// The difficulty of any puzzle, judged by its [rating](rate) alone.
    /// Puzzles that need harder techniques than these count as master.
    pub fn of(givens: &Board) -> Self {
        let rating = rate(givens);
        Self::ALL
            .into_iter()
            .find(|difficulty| rating.is_some_and(|r| difficulty.techniques().contains(&r)))
            .unwrap_or(Self::Master)
    }

    /// The possible [ratings](rate) of puzzles of this difficulty.
    pub const fn techniques(self) -> RangeInclusive<Technique> {
        match self {
            Self::Easy => Technique::HiddenSingle..=Technique::HiddenSingle,
            Self::Normal => Technique::NakedSingle..=Technique::NakedSingle,
            Self::Hard => Technique::LockedCandidates..=Technique::XWing,
            Self::Expert => Technique::Skyscraper..=Technique::Swordfish,
            Self::Master => Technique::XyzWing..=Technique::XyChain,
        }
    }
}

/// A puzzle with exactly one solution.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Puzzle {
    givens: Board,
    solution: Board,
}

impl Puzzle {
    /// Generates a puzzle. The same seed and difficulty always give the same
    /// puzzle, on every platform.
    pub fn generate(seed: u64, difficulty: Difficulty) -> Self {
        Self::generate_with(Rules::Classic, seed, difficulty)
    }

    /// Like [`generate`](Self::generate), with other rules.
    pub fn generate_with(rules: Rules, seed: u64, difficulty: Difficulty) -> Self {
        let mut rng = Rng::new(seed);
        // Digging can get stuck above the target clue count, or give a puzzle
        // of another difficulty. Then start over from a fresh solution.
        loop {
            let solution = random_solution(rules, &mut rng);
            let Some(givens) = dig(solution, difficulty.clues(rules), &mut rng) else {
                continue;
            };
            if rate(&givens).is_some_and(|rating| difficulty.techniques().contains(&rating)) {
                return Self { givens, solution };
            }
        }
    }

    /// Uses clues from elsewhere, or returns `None` if they do not have
    /// exactly one solution.
    pub fn from_givens(givens: Board) -> Option<Self> {
        let solution = solve(&givens)?;
        has_unique_solution(&givens).then_some(Self { givens, solution })
    }

    /// The starting clues.
    pub const fn givens(&self) -> &Board {
        &self.givens
    }

    /// The only solution.
    pub const fn solution(&self) -> &Board {
        &self.solution
    }
}

/// Clears cells in random order, keeping the solution unique, until `target`
/// clues remain. Returns `None` if that is not possible in this order.
fn dig(solution: Board, target: usize, rng: &mut Rng) -> Option<Board> {
    let mut order: Vec<Position> = solution.rules().cells().collect();
    rng.shuffle(&mut order);

    let mut board = solution;
    let mut clues = order.len();
    for pos in order {
        if clues == target {
            break;
        }
        let digit = board.get(pos);
        board.set(pos, None);
        if has_unique_solution(&board) {
            clues -= 1;
        } else {
            board.set(pos, digit);
        }
    }
    (clues == target).then_some(board)
}
