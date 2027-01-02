//! JavaScript bindings for `rsdoku-core`. This crate only converts types; the
//! rules of the game live in the core.
//!
//! Cells are row-major indices in `0..81`. An empty cell is digit 0.

use rsdoku_core as core;
use rsdoku_core::{Digit, DigitSet, Position, Unit};
use wasm_bindgen::prelude::*;

/// How hard a new puzzle is.
#[wasm_bindgen]
#[derive(Clone, Copy)]
pub enum Difficulty {
    Easy,
    Normal,
    Hard,
    Expert,
    Master,
}

impl From<Difficulty> for core::Difficulty {
    fn from(difficulty: Difficulty) -> Self {
        match difficulty {
            Difficulty::Easy => Self::Easy,
            Difficulty::Normal => Self::Normal,
            Difficulty::Hard => Self::Hard,
            Difficulty::Expert => Self::Expert,
            Difficulty::Master => Self::Master,
        }
    }
}

impl From<core::Difficulty> for Difficulty {
    fn from(difficulty: core::Difficulty) -> Self {
        match difficulty {
            core::Difficulty::Easy => Self::Easy,
            core::Difficulty::Normal => Self::Normal,
            core::Difficulty::Hard => Self::Hard,
            core::Difficulty::Expert => Self::Expert,
            core::Difficulty::Master => Self::Master,
        }
    }
}

/// Which cells there are, and which of them must not share a digit.
#[wasm_bindgen]
#[derive(Clone, Copy)]
pub enum Rules {
    Classic,
    /// The two long diagonals hold each digit once too.
    Diagonal,
    /// Digits 1 to 6 in the six rows and columns at the top left, with boxes of
    /// two rows by three columns. The other cells stay empty.
    Mini,
}

impl From<Rules> for core::Rules {
    fn from(rules: Rules) -> Self {
        match rules {
            Rules::Classic => Self::Classic,
            Rules::Diagonal => Self::Diagonal,
            Rules::Mini => Self::Mini,
        }
    }
}

/// What happened to a move.
#[wasm_bindgen]
pub enum MoveResult {
    Ok,
    /// Rejected: the cell is a starting clue.
    GivenCell,
    /// Rejected: notes can only be made in empty cells.
    FilledCell,
}

/// A way of reasoning about the board, from easiest to hardest.
#[wasm_bindgen]
#[derive(Clone, Copy)]
pub enum Technique {
    HiddenSingle,
    NakedSingle,
    LockedCandidates,
    NakedPair,
    HiddenPair,
    NakedTriple,
    HiddenTriple,
    XWing,
    Skyscraper,
    XyWing,
    Swordfish,
    XyzWing,
    UniqueRectangle,
    SimpleColoring,
    XyChain,
}

impl From<core::Technique> for Technique {
    fn from(technique: core::Technique) -> Self {
        match technique {
            core::Technique::HiddenSingle => Self::HiddenSingle,
            core::Technique::NakedSingle => Self::NakedSingle,
            core::Technique::LockedCandidates => Self::LockedCandidates,
            core::Technique::NakedPair => Self::NakedPair,
            core::Technique::HiddenPair => Self::HiddenPair,
            core::Technique::NakedTriple => Self::NakedTriple,
            core::Technique::HiddenTriple => Self::HiddenTriple,
            core::Technique::XWing => Self::XWing,
            core::Technique::Skyscraper => Self::Skyscraper,
            core::Technique::XyWing => Self::XyWing,
            core::Technique::Swordfish => Self::Swordfish,
            core::Technique::XyzWing => Self::XyzWing,
            core::Technique::UniqueRectangle => Self::UniqueRectangle,
            core::Technique::SimpleColoring => Self::SimpleColoring,
            core::Technique::XyChain => Self::XyChain,
        }
    }
}

/// One step of a hint. Singles place their only digit in their only cell; other
/// techniques rule out candidates.
#[wasm_bindgen(getter_with_clone)]
pub struct HintStep {
    #[wasm_bindgen(readonly)]
    pub technique: Technique,
    /// Where the pattern is, as `0..9` for rows, `9..18` for columns and
    /// `18..27` for boxes, and 27 and 28 for diagonals. The order is described on `Step::units` in the core.
    #[wasm_bindgen(readonly)]
    pub units: Vec<u8>,
    /// The cells that form the pattern. The order is described on
    /// `Step::cells` in the core.
    #[wasm_bindgen(readonly)]
    pub cells: Vec<u8>,
    /// For each cell on the board, the digits worth showing as part of the
    /// pattern, in the same format as `Game.notes()`. Zero outside the pattern.
    #[wasm_bindgen(readonly)]
    pub pattern: Vec<u16>,
    /// The digits that form the pattern, in the same format as `Game.notes()`.
    #[wasm_bindgen(readonly)]
    pub digits: u16,
    /// For each cell on the board, the digits this step rules out, in the same
    /// format as `Game.notes()`.
    #[wasm_bindgen(readonly)]
    pub removed: Vec<u16>,
}

impl HintStep {
    /// `candidates` are the possible digits before this step for each cell, and
    /// are updated to those after it.
    fn new(step: core::Step, candidates: &mut [DigitSet]) -> Self {
        let mut pattern = vec![0; 81];
        for pos in &step.cells {
            let digits = step.digits_in(*pos, candidates[pos.index()]);
            pattern[pos.index()] = bits(digits);
        }
        let mut removed = vec![0; 81];
        for (pos, digits) in step.removed {
            removed[pos.index()] = bits(digits);
            let left = candidates[pos.index()].intersection(digits.complement());
            candidates[pos.index()] = left;
        }
        let unit_index = |unit| match unit {
            Unit::Row(index) => index as u8,
            Unit::Col(index) => 9 + index as u8,
            Unit::Box(index) | Unit::MiniBox(index) => 18 + index as u8,
            Unit::Diagonal(index) => 27 + index as u8,
        };
        Self {
            technique: step.technique.into(),
            units: step.units.into_iter().map(unit_index).collect(),
            cells: indices(step.cells),
            pattern,
            digits: bits(step.digits),
            removed,
        }
    }
}

/// A game in progress.
#[wasm_bindgen]
pub struct Game(core::Game);

#[wasm_bindgen]
impl Game {
    /// Starts a new puzzle. The same seed always gives the same puzzle.
    pub fn generate(seed: u64, difficulty: Difficulty) -> Self {
        let puzzle = core::Puzzle::generate(seed, difficulty.into());
        Self(core::Game::new(*puzzle.givens()))
    }

    /// Like `generate()`, with other rules.
    #[wasm_bindgen(js_name = generateWith)]
    pub fn generate_with(rules: Rules, seed: u64, difficulty: Difficulty) -> Self {
        let puzzle = core::Puzzle::generate_with(rules.into(), seed, difficulty.into());
        Self(core::Game::new(*puzzle.givens()))
    }

    /// The rules of the puzzle being played.
    pub fn rules(&self) -> Rules {
        match self.0.givens().rules() {
            core::Rules::Diagonal => Rules::Diagonal,
            core::Rules::Mini => Rules::Mini,
            // `Rules` is non-exhaustive, so a wildcard is required.
            _ => Rules::Classic,
        }
    }

    /// Starts a puzzle given as 81 digits, with 0 for empty cells, after an X
    /// if the diagonals count, or as 36 after an M. Throws unless it has exactly one solution.
    #[wasm_bindgen(js_name = fromPuzzle)]
    pub fn from_puzzle(text: &str) -> Result<Self, JsError> {
        let puzzle = core::Puzzle::from_givens(text.parse()?)
            .ok_or_else(|| JsError::new("puzzle must have exactly one solution"))?;
        Ok(Self(core::Game::new(*puzzle.givens())))
    }

    /// How many solutions a puzzle in the format of `fromPuzzle()` has, where 2
    /// stands for several.
    #[wasm_bindgen(js_name = countSolutions)]
    pub fn count_solutions(text: &str) -> Result<u8, JsError> {
        Ok(core::count_solutions(&text.parse()?, 2) as u8)
    }

    /// The solved puzzle, in the format of `digits()`.
    pub fn solution(&self) -> Vec<u8> {
        let solution = core::solve(self.0.givens()).unwrap_or(*self.0.givens());
        digits(&solution)
    }

    /// The hardest technique that the puzzle takes, or nothing if it needs
    /// harder reasoning than the hints cover.
    #[wasm_bindgen(js_name = hardestTechnique)]
    pub fn hardest_technique(&self) -> Option<Technique> {
        core::rate(self.0.givens()).map(Technique::from)
    }

    /// The puzzle being played, in the format of `fromPuzzle()`.
    pub fn puzzle(&self) -> String {
        self.0.givens().to_string().replace('.', "0")
    }

    /// The difficulty of the puzzle being played.
    pub fn difficulty(&self) -> Difficulty {
        core::Difficulty::of(self.0.givens()).into()
    }

    /// Restores a game from `save()`. Throws if the text is not a valid save.
    pub fn load(text: &str) -> Result<Self, JsError> {
        Ok(Self(core::Game::load(text)?))
    }

    /// Serializes the game and its history to text.
    pub fn save(&self) -> String {
        self.0.save()
    }

    /// The digit in each cell, or 0.
    pub fn digits(&self) -> Vec<u8> {
        digits(self.0.board())
    }

    /// The notes in each cell, with bit `d - 1` set for digit `d`.
    pub fn notes(&self) -> Vec<u16> {
        Position::all().map(|pos| bits(self.0.notes(pos))).collect()
    }

    /// The cells whose digit is repeated in one of their units.
    pub fn conflicts(&self) -> Vec<u8> {
        indices(self.0.board().conflicts())
    }

    /// The cells filled in with a digit that differs from the solution.
    pub fn mistakes(&self) -> Vec<u8> {
        indices(self.0.mistakes())
    }

    /// The reasoning that leads to one more digit, assuming there are no
    /// mistakes. The last step places the digit. Empty if the board is full or
    /// needs harder reasoning than the hints cover.
    pub fn hint(&self) -> Vec<HintStep> {
        let steps = core::next_placement(self.0.givens(), self.0.board()).unwrap_or_default();
        let mut candidates: Vec<_> = Position::all()
            .map(|pos| self.0.board().candidates(pos))
            .collect();
        steps
            .into_iter()
            .map(|step| HintStep::new(step, &mut candidates))
            .collect()
    }

    #[wasm_bindgen(js_name = isGiven)]
    pub fn is_given(&self, cell: usize) -> Result<bool, JsError> {
        Ok(self.0.is_given(position(cell)?))
    }

    #[wasm_bindgen(js_name = isSolved)]
    pub fn is_solved(&self) -> bool {
        self.0.is_solved()
    }

    pub fn place(&mut self, cell: usize, value: u8) -> Result<MoveResult, JsError> {
        Ok(self.0.place(position(cell)?, digit(value)?).into())
    }

    pub fn erase(&mut self, cell: usize) -> Result<MoveResult, JsError> {
        Ok(self.0.erase(position(cell)?).into())
    }

    #[wasm_bindgen(js_name = toggleNote)]
    pub fn toggle_note(&mut self, cell: usize, value: u8) -> Result<MoveResult, JsError> {
        Ok(self.0.toggle_note(position(cell)?, digit(value)?).into())
    }

    /// Notes all possible digits in each empty cell without notes.
    #[wasm_bindgen(js_name = fillNotes)]
    pub fn fill_notes(&mut self) {
        self.0.fill_notes();
    }

    /// Returns the cell that changed, if any.
    pub fn undo(&mut self) -> Option<usize> {
        self.0.undo().map(Position::index)
    }

    /// Goes back to before the first mistake and returns the number of moves
    /// undone.
    #[wasm_bindgen(js_name = undoMistakes)]
    pub fn undo_mistakes(&mut self) -> usize {
        self.0.undo_mistakes()
    }

    /// Returns the cell that changed, if any.
    pub fn redo(&mut self) -> Option<usize> {
        self.0.redo().map(Position::index)
    }

    #[wasm_bindgen(js_name = canUndo)]
    pub fn can_undo(&self) -> bool {
        self.0.can_undo()
    }

    #[wasm_bindgen(js_name = canRedo)]
    pub fn can_redo(&self) -> bool {
        self.0.can_redo()
    }
}

impl From<Result<(), core::MoveError>> for MoveResult {
    fn from(result: Result<(), core::MoveError>) -> Self {
        match result {
            Ok(()) => Self::Ok,
            Err(core::MoveError::FilledCell) => Self::FilledCell,
            // `MoveError` is non-exhaustive, so a wildcard is required.
            Err(_) => Self::GivenCell,
        }
    }
}

/// Sets bit `d - 1` for each digit `d`.
fn bits(digits: DigitSet) -> u16 {
    digits.iter().fold(0, |bits, d| bits | 1 << (d.get() - 1))
}

fn digits(board: &core::Board) -> Vec<u8> {
    Position::all()
        .map(|pos| board.get(pos).map_or(0, Digit::get))
        .collect()
}

fn indices(cells: impl IntoIterator<Item = Position>) -> Vec<u8> {
    cells.into_iter().map(|pos| pos.index() as u8).collect()
}

fn position(cell: usize) -> Result<Position, JsError> {
    Position::from_index(cell).ok_or_else(|| JsError::new("cell must be in 0..81"))
}

fn digit(value: u8) -> Result<Digit, JsError> {
    Digit::new(value).ok_or_else(|| JsError::new("digit must be in 1..=9"))
}
