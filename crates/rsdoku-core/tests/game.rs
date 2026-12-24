use proptest::prelude::*;
use rsdoku_core::{Board, Difficulty, Digit, DigitSet, Game, MoveError, Position, Puzzle};

fn pos(row: usize, col: usize) -> Position {
    Position::new(row, col).unwrap()
}

fn digit(value: u8) -> Digit {
    Digit::new(value).unwrap()
}

/// A game whose only clue is a 5 in the top-left corner.
fn game() -> Game {
    let mut givens = Board::EMPTY;
    givens.set(pos(0, 0), Some(digit(5)));
    Game::new(givens)
}

#[test]
fn givens_cannot_be_changed() {
    let mut game = game();
    let given = pos(0, 0);
    assert!(game.is_given(given));
    assert_eq!(game.place(given, digit(1)), Err(MoveError::GivenCell));
    assert_eq!(game.erase(given), Err(MoveError::GivenCell));
    assert_eq!(game.toggle_note(given, digit(1)), Err(MoveError::GivenCell));
    assert_eq!(game.board().get(given), Some(digit(5)));
    assert_eq!(game.undo(), None);
}

#[test]
fn placing_a_digit_clears_notes_and_undo_restores_them() {
    let mut game = game();
    let cell = pos(4, 4);
    game.toggle_note(cell, digit(1)).unwrap();
    game.toggle_note(cell, digit(2)).unwrap();
    let notes = game.notes(cell);
    assert_eq!(notes.len(), 2);

    game.place(cell, digit(3)).unwrap();
    assert_eq!(game.notes(cell), DigitSet::EMPTY);
    assert_eq!(game.toggle_note(cell, digit(1)), Err(MoveError::FilledCell));

    assert_eq!(game.undo(), Some(cell));
    assert_eq!(game.board().get(cell), None);
    assert_eq!(game.notes(cell), notes);
}

#[test]
fn a_new_move_discards_redo_history() {
    let mut game = game();
    game.place(pos(1, 1), digit(1)).unwrap();
    game.undo();
    game.place(pos(2, 2), digit(2)).unwrap();
    assert_eq!(game.redo(), None);
}

#[test]
fn moves_without_effect_are_not_recorded() {
    let mut game = game();
    let cell = pos(1, 1);
    game.erase(cell).unwrap();
    assert_eq!(game.undo(), None);

    game.place(cell, digit(1)).unwrap();
    game.undo();
    game.erase(cell).unwrap();
    assert_eq!(game.redo(), Some(cell));
    game.place(cell, digit(1)).unwrap();
    game.undo();
    assert_eq!(game.undo(), None);
}

#[test]
fn rule_breaking_digits_are_accepted_and_reported() {
    let mut game = game();
    game.place(pos(0, 8), digit(5)).unwrap();
    assert_eq!(
        game.board().conflicts().collect::<Vec<_>>(),
        [pos(0, 0), pos(0, 8)]
    );
}

#[test]
fn filling_in_the_solution_wins() {
    let puzzle = Puzzle::generate(7, Difficulty::Hard);
    let mut game = Game::new(*puzzle.givens());
    for (pos, digit) in puzzle.solution().filled() {
        if !game.is_given(pos) {
            assert!(!game.is_solved());
            game.place(pos, digit).unwrap();
        }
    }
    assert!(game.is_solved());
}

type Snapshot = (Board, Vec<DigitSet>);

fn snapshot(game: &Game) -> Snapshot {
    (
        *game.board(),
        Position::all().map(|pos| game.notes(pos)).collect(),
    )
}

proptest! {
    #[test]
    fn undo_and_redo_retrace_every_move(
        // Few cells and digits, so that moves often hit the same cell.
        moves in prop::collection::vec((0..3u8, 0..6usize, 1..=3u8), 0..60)
    ) {
        let mut game = game();
        let mut history = vec![snapshot(&game)];
        for (kind, index, value) in moves {
            let cell = Position::from_index(index).unwrap();
            let _ = match kind {
                0 => game.place(cell, digit(value)),
                1 => game.erase(cell),
                _ => game.toggle_note(cell, digit(value)),
            };
            let now = snapshot(&game);
            if history.last() != Some(&now) {
                history.push(now);
            }
        }

        for expected in history.iter().rev().skip(1) {
            prop_assert!(game.undo().is_some());
            prop_assert_eq!(&snapshot(&game), expected);
        }
        prop_assert_eq!(game.undo(), None);

        for expected in history.iter().skip(1) {
            prop_assert!(game.redo().is_some());
            prop_assert_eq!(&snapshot(&game), expected);
        }
        prop_assert_eq!(game.redo(), None);
    }
}
