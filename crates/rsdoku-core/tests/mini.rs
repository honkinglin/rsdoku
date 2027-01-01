//! Puzzles on the smaller board of 6×6 cells.

use rsdoku_core::{
    Board, Difficulty, Digit, DigitSet, Game, LoadError, MoveError, ParseBoardError, Position,
    Puzzle, Rules, Unit, count_solutions, next_placement, rate,
};

fn pos(row: usize, col: usize) -> Position {
    Position::new(row, col).unwrap()
}

fn digit(value: u8) -> Digit {
    Digit::new(value).unwrap()
}

#[test]
fn has_six_of_each_unit() {
    assert_eq!(Rules::Mini.cells().count(), 36);
    assert_eq!(Rules::Mini.digits().len(), 6);
    assert_eq!(Rules::Mini.units().count(), 18);
    for unit in Rules::Mini.units() {
        let on_board = unit.cells().filter(|&pos| Rules::Mini.has(pos));
        assert_eq!(on_board.count(), 6, "{unit:?}");
    }
    for index in 0..6 {
        let unit = Unit::MiniBox(index);
        let cells: Vec<_> = unit.cells().collect();
        assert_eq!(cells.len(), 6);
        assert!(Position::all().all(|pos| unit.contains(pos) == cells.contains(&pos)));
    }
    assert_eq!(Rules::Mini.box_of(pos(3, 4)), Unit::MiniBox(3));
    // Five in the row, five in the column and two more in the box.
    for cell in Rules::Mini.cells() {
        assert_eq!(Rules::Mini.peers(cell).count(), 12);
    }
}

#[test]
fn text_has_36_cells_after_an_m() {
    let text = format!("M1{}6", ".".repeat(34));
    let board: Board = text.parse().unwrap();
    assert_eq!(board.rules(), Rules::Mini);
    assert_eq!(board.get(pos(5, 5)), Some(digit(6)));
    assert_eq!(board.to_string(), text);
    let wrong = format!("M{}", ".".repeat(81)).parse::<Board>();
    assert_eq!(wrong, Err(ParseBoardError::WrongLength(81)));
    let wrong = ".".repeat(36).parse::<Board>();
    assert_eq!(wrong, Err(ParseBoardError::WrongLength(36)));
}

#[test]
fn larger_digits_do_not_belong() {
    let board: Board = format!("M7{}", ".".repeat(35)).parse().unwrap();
    assert_eq!(board.conflicts().collect::<Vec<_>>(), [pos(0, 0)]);
    assert_eq!(count_solutions(&board, 1), 0);
    let empty = Board::empty(Rules::Mini);
    assert_eq!(empty.candidates(pos(0, 0)), Rules::Mini.digits());
    assert_eq!(empty.candidates(pos(0, 6)), DigitSet::EMPTY);
}

#[test]
fn games_stay_on_the_board() {
    let mut game = Game::new(Board::empty(Rules::Mini));
    assert_eq!(game.place(pos(0, 0), digit(7)), Err(MoveError::OffBoard));
    assert_eq!(game.place(pos(0, 6), digit(1)), Err(MoveError::OffBoard));
    assert_eq!(
        game.toggle_note(pos(0, 0), digit(7)),
        Err(MoveError::OffBoard)
    );
    game.fill_notes();
    assert!(Position::all().all(|pos| game.notes(pos).is_empty() != Rules::Mini.has(pos)));
    game.place(pos(0, 0), digit(6)).unwrap();
    assert!(!game.notes(pos(1, 2)).contains(digit(6)));
    assert!(game.notes(pos(2, 2)).contains(digit(6)));
    assert_eq!(
        Game::load(&game.save()).unwrap().board().to_string(),
        game.board().to_string()
    );
    let damaged = format!("rsdoku1 M{} 0 6=1", ".".repeat(36));
    assert!(matches!(Game::load(&damaged), Err(LoadError::Corrupt)));
}

#[test]
fn puzzles_of_every_difficulty_can_be_explained() {
    for difficulty in Difficulty::ALL {
        for seed in 0..6 {
            let puzzle = Puzzle::generate_with(Rules::Mini, seed, difficulty);
            let givens = puzzle.givens();
            assert_eq!(givens.filled().count(), difficulty.clues(Rules::Mini));
            assert_eq!(count_solutions(givens, 2), 1);
            assert_eq!(Difficulty::of(givens), difficulty);
            assert!(difficulty.techniques().contains(&rate(givens).unwrap()));
            assert!(puzzle.solution().is_solved());
            let mut board = *givens;
            while !board.is_full() {
                let steps = next_placement(givens, &board).unwrap();
                for step in &steps {
                    assert!(step.cells.iter().all(|&pos| Rules::Mini.has(pos)));
                    for &(pos, digits) in &step.removed {
                        let right = puzzle.solution().get(pos).unwrap();
                        assert!(!digits.contains(right), "{givens}");
                    }
                }
                let (pos, digit) = steps.last().unwrap().placement().unwrap();
                assert_eq!(puzzle.solution().get(pos), Some(digit));
                board.set(pos, Some(digit));
            }
        }
    }
}

#[test]
fn seeds_stay_the_same() {
    let easy = Puzzle::generate_with(Rules::Mini, 1, Difficulty::Easy);
    let master = Puzzle::generate_with(Rules::Mini, 1, Difficulty::Master);
    assert_eq!(
        easy.givens().to_string(),
        "M.2..5.56...4...53.315462....152.1..3"
    );
    assert_eq!(
        master.givens().to_string(),
        "M.2....1...6.4.......214...5..2...3.."
    );
}
