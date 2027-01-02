use proptest::prelude::*;
use rsdoku_core::{
    Board, Difficulty, Digit, DigitSet, Game, LoadError, MoveError, Position, Puzzle,
};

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
fn placing_a_digit_removes_it_from_the_notes_it_rules_out() {
    let mut game = game();
    let (row, col, in_box, other) = (pos(4, 0), pos(0, 4), pos(3, 3), pos(8, 8));
    for cell in [row, col, in_box, other] {
        game.toggle_note(cell, digit(1)).unwrap();
        game.toggle_note(cell, digit(2)).unwrap();
    }
    let before = snapshot(&game);

    game.place(pos(4, 4), digit(1)).unwrap();
    let only_two: DigitSet = [digit(2)].into_iter().collect();
    for cell in [row, col, in_box] {
        assert_eq!(game.notes(cell), only_two);
    }
    assert_eq!(game.notes(other).len(), 2);

    let after = snapshot(&game);
    assert_eq!(game.undo(), Some(pos(4, 4)));
    assert_eq!(snapshot(&game), before);
    assert_eq!(game.redo(), Some(pos(4, 4)));
    assert_eq!(snapshot(&game), after);
}

#[test]
fn filling_notes_keeps_those_of_the_player() {
    let puzzle = Puzzle::generate(7, Difficulty::Hard);
    let mut game = Game::new(*puzzle.givens());
    let empty = |pos: &Position| puzzle.givens().get(*pos).is_none();
    let own = Position::all().find(empty).unwrap();
    game.toggle_note(own, digit(1)).unwrap();
    let before = snapshot(&game);

    game.fill_notes();
    assert_eq!(game.notes(own).len(), 1);
    for pos in Position::all().filter(empty).filter(|&pos| pos != own) {
        assert_eq!(game.notes(pos), game.board().candidates(pos));
        assert!(
            game.notes(pos)
                .contains(puzzle.solution().get(pos).unwrap())
        );
    }

    // Nothing is left to fill, so this is not a move.
    game.fill_notes();
    assert!(game.undo().is_some());
    assert_eq!(snapshot(&game), before);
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
fn mistakes_are_digits_that_differ_from_the_solution() {
    let puzzle = Puzzle::generate(7, Difficulty::Easy);
    let mut game = Game::new(*puzzle.givens());
    let mut empty = Position::all().filter(|&pos| puzzle.givens().get(pos).is_none());
    let (right, wrong) = (empty.next().unwrap(), empty.next().unwrap());
    let answer = |pos| puzzle.solution().get(pos).unwrap();

    game.place(right, answer(right)).unwrap();
    assert_eq!(game.mistakes(), []);
    game.place(wrong, digit(answer(wrong).get() % 9 + 1))
        .unwrap();
    assert_eq!(game.mistakes(), [wrong]);
}

#[test]
fn undoing_mistakes_goes_back_to_before_the_first_one() {
    let puzzle = Puzzle::generate(7, Difficulty::Easy);
    let mut game = Game::new(*puzzle.givens());
    let empty: Vec<_> = Position::all()
        .filter(|&pos| puzzle.givens().get(pos).is_none())
        .collect();
    let answer = |index: usize| puzzle.solution().get(empty[index]).unwrap();
    let wrong = |index: usize| digit(answer(index).get() % 9 + 1);

    // A mistake that was put right does not count.
    game.place(empty[0], wrong(0)).unwrap();
    game.place(empty[0], answer(0)).unwrap();
    let before = game.board().to_string();
    assert_eq!(game.undo_mistakes(), 0);

    game.place(empty[1], wrong(1)).unwrap();
    game.place(empty[2], answer(2)).unwrap();
    game.place(empty[3], wrong(3)).unwrap();
    let after = game.board().to_string();
    assert_eq!(game.undo_mistakes(), 3);
    assert_eq!(game.board().to_string(), before);
    for _ in 0..3 {
        game.redo().unwrap();
    }
    assert_eq!(game.board().to_string(), after);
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

#[test]
fn saves_from_this_version_stay_readable() {
    let mut game = game();
    game.toggle_note(pos(1, 1), digit(3)).unwrap();
    game.toggle_note(pos(1, 1), digit(7)).unwrap();
    game.place(pos(1, 1), digit(7)).unwrap();
    game.erase(pos(1, 1)).unwrap();
    game.undo();
    // Players have saves in this format, so it must not change by accident.
    let save = format!("rsdoku1 5{} 1 10?3 10?37 10=7 10?", ".".repeat(80));
    assert_eq!(game.save(), save);
    assert_eq!(Game::load(&save).unwrap().save(), save);
}

#[test]
fn moves_that_change_several_cells_are_saved_as_one() {
    let mut game = game();
    game.toggle_note(pos(1, 1), digit(3)).unwrap();
    game.toggle_note(pos(1, 2), digit(3)).unwrap();
    game.place(pos(1, 1), digit(3)).unwrap();
    let save = format!("rsdoku1 5{} 0 10?3 11?3 10=3+11?", ".".repeat(80));
    assert_eq!(game.save(), save);
    assert_eq!(Game::load(&save).unwrap().save(), save);
}

#[test]
fn old_saves_keep_notes_that_would_now_be_removed() {
    let save = format!("rsdoku1 5{} 0 11?3 10=3", ".".repeat(80));
    let game = Game::load(&save).unwrap();
    assert!(game.notes(pos(1, 2)).contains(digit(3)));
    assert_eq!(game.save(), save);
}

#[test]
fn damaged_saves_are_rejected() {
    let givens = format!("5{}", ".".repeat(80));
    for text in ["", "rsdoku2", "hello world"] {
        assert_eq!(Game::load(text).unwrap_err(), LoadError::UnknownVersion);
    }
    for rest in [
        String::new(),
        "5.. 0".to_owned(),
        givens.clone(),
        format!("{givens} x"),
        format!("{givens} 1"),      // Nothing to undo.
        format!("{givens} 0 0=1"),  // Changes a clue.
        format!("{givens} 0 81=1"), // Off the board.
        format!("{givens} 0 1=0"),
        format!("{givens} 0 1=12"),
        format!("{givens} 0 1="),
        format!("{givens} 0 1?x"),
        format!("{givens} 0 1"),
        format!("{givens} 0 1=1+"),
        format!("{givens} 0 1=1+0=1"),
    ] {
        let text = format!("rsdoku1 {rest}");
        assert_eq!(Game::load(&text).unwrap_err(), LoadError::Corrupt, "{text}");
    }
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
    fn loading_never_panics(text in "rsdoku1 [5.]{81} [0-3]([ +][0-9]{1,2}[=?][0-9]{0,3}){0,5}") {
        let _ = Game::load(&text);
    }

    #[test]
    fn save_and_load_keep_the_board_and_whole_history(
        moves in prop::collection::vec((0..5u8, 0..6usize, 1..=3u8), 0..60)
    ) {
        let mut game = game();
        for (kind, index, value) in moves {
            let cell = Position::from_index(index).unwrap();
            let _ = match kind {
                0 => game.place(cell, digit(value)),
                1 => game.erase(cell),
                2 => game.toggle_note(cell, digit(value)),
                3 => { game.fill_notes(); Ok(()) }
                _ => { game.undo(); Ok(()) }
            };
        }
        let mut loaded = Game::load(&game.save()).unwrap();
        prop_assert_eq!(snapshot(&loaded), snapshot(&game));
        while game.redo().is_some() {
            prop_assert!(loaded.redo().is_some());
            prop_assert_eq!(snapshot(&loaded), snapshot(&game));
        }
        prop_assert!(!loaded.can_redo());
        while game.undo().is_some() {
            prop_assert!(loaded.undo().is_some());
            prop_assert_eq!(snapshot(&loaded), snapshot(&game));
        }
        prop_assert!(!loaded.can_undo());
    }

    #[test]
    fn undo_and_redo_retrace_every_move(
        // Few cells and digits, so that moves often hit the same cell.
        moves in prop::collection::vec((0..4u8, 0..6usize, 1..=3u8), 0..60)
    ) {
        let mut game = game();
        let mut history = vec![snapshot(&game)];
        for (kind, index, value) in moves {
            let cell = Position::from_index(index).unwrap();
            let _ = match kind {
                0 => game.place(cell, digit(value)),
                1 => game.erase(cell),
                2 => game.toggle_note(cell, digit(value)),
                _ => { game.fill_notes(); Ok(()) }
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
