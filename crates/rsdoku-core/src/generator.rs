use crate::rng::Rng;
use crate::solver::{has_unique_solution, random_solution};
use crate::{Board, Position};

/// How many clues a generated puzzle starts with.
///
/// Clue count is only a rough proxy for how hard a puzzle is to solve.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Difficulty {
    /// 40 clues.
    Easy,
    /// 34 clues.
    Normal,
    /// 28 clues.
    Hard,
}

impl Difficulty {
    /// All difficulties, easiest first.
    pub const ALL: [Self; 3] = [Self::Easy, Self::Normal, Self::Hard];

    /// The exact number of clues in puzzles of this difficulty.
    pub const fn clues(self) -> usize {
        match self {
            Self::Easy => 40,
            Self::Normal => 34,
            Self::Hard => 28,
        }
    }
}

/// A generated puzzle with exactly one solution.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Puzzle {
    givens: Board,
    solution: Board,
}

impl Puzzle {
    /// Generates a puzzle. The same seed and difficulty always give the same
    /// puzzle, on every platform.
    pub fn generate(seed: u64, difficulty: Difficulty) -> Self {
        let mut rng = Rng::new(seed);
        // Digging occasionally gets stuck above the target clue count, in
        // which case we start over from a fresh solution.
        loop {
            let solution = random_solution(&mut rng);
            if let Some(givens) = dig(solution, difficulty.clues(), &mut rng) {
                return Self { givens, solution };
            }
        }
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
    let mut order: Vec<Position> = Position::all().collect();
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
