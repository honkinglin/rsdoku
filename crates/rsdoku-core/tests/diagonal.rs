use std::collections::HashSet;

use rsdoku_core::{
    Board, Difficulty, Digit, Game, Position, Puzzle, Rules, Technique, Unit, count_solutions,
    has_unique_solution, next_placement, rate, solve,
};

fn at(row: usize, col: usize) -> Position {
    Position::new(row, col).unwrap()
}

#[test]
fn diagonals_are_two_more_units() {
    assert_eq!(Rules::Classic.units().count(), 27);
    assert_eq!(Rules::Diagonal.units().count(), 29);
    for unit in Rules::Diagonal.units() {
        let cells: Vec<_> = unit.cells().collect();
        assert_eq!(cells.len(), 9, "{unit:?}");
        assert!(cells.is_sorted(), "{unit:?}");
        assert!(Position::all().all(|pos| unit.contains(pos) == cells.contains(&pos)));
    }
    // 20 classic peers; 6 more on one diagonal, 12 more on both.
    assert_eq!(Rules::Diagonal.peers(at(0, 1)).count(), 20);
    assert_eq!(Rules::Diagonal.peers(at(0, 0)).count(), 26);
    assert_eq!(Rules::Diagonal.peers(at(4, 4)).count(), 32);
}

#[test]
fn the_text_of_a_board_tells_its_rules() {
    let empty = Board::empty(Rules::Diagonal);
    assert_eq!(empty.to_string(), format!("X{}", ".".repeat(81)));
    assert_eq!(empty.to_string().parse(), Ok(empty));
    assert_ne!(empty, Board::EMPTY);
    assert!("X".repeat(82).parse::<Board>().is_err());
    assert!(format!("{}X", ".".repeat(81)).parse::<Board>().is_err());
}

#[test]
fn a_digit_repeated_on_a_diagonal_is_a_conflict() {
    let digit = Digit::new(5);
    for (rules, expected) in [(Rules::Classic, 0), (Rules::Diagonal, 2)] {
        for other in [at(8, 8), at(4, 4)] {
            let mut board = Board::empty(rules);
            board.set(at(0, 0), digit);
            board.set(other, digit);
            assert_eq!(board.conflicts().count(), expected);
            assert_eq!(count_solutions(&board, 1), 1 - expected / 2);
        }
    }
}

fn check_puzzles(difficulty: Difficulty) {
    for seed in 0..40 {
        let puzzle = Puzzle::generate_with(Rules::Diagonal, seed, difficulty);
        let givens = puzzle.givens();
        let context = format!("{difficulty:?} seed {seed}: {givens}");
        assert_eq!(givens.rules(), Rules::Diagonal, "{context}");
        assert!(has_unique_solution(givens), "{context}");
        assert_eq!(
            givens.filled().count(),
            difficulty.clues(Rules::Diagonal),
            "{context}"
        );
        assert_eq!(Difficulty::of(givens), difficulty, "{context}");
        assert_eq!(solve(givens).as_ref(), Some(puzzle.solution()), "{context}");
        for unit in Rules::Diagonal.units() {
            let digits: HashSet<_> = unit
                .cells()
                .map(|pos| puzzle.solution().get(pos).unwrap())
                .collect();
            assert_eq!(digits.len(), 9, "{unit:?} {context}");
        }

        // Every hint on the way to the solution is sound.
        let mut board = *givens;
        while !board.is_full() {
            let steps = next_placement(givens, &board).expect("never needs guessing");
            for (pos, digits) in steps.iter().flat_map(|step| &step.removed) {
                let answer = puzzle.solution().get(*pos).unwrap();
                assert!(!digits.contains(answer), "{context}");
            }
            let (pos, digit) = steps.last().unwrap().placement().unwrap();
            assert_eq!(puzzle.solution().get(pos), Some(digit), "{context}");
            board.set(pos, Some(digit));
        }
        assert!(board.is_solved(), "{context}");
    }
}

// One test per difficulty, so that they run in parallel.
#[test]
fn easy_puzzles_are_sound() {
    check_puzzles(Difficulty::Easy);
}

#[test]
fn normal_puzzles_are_sound() {
    check_puzzles(Difficulty::Normal);
}

#[test]
fn hard_puzzles_are_sound() {
    check_puzzles(Difficulty::Hard);
}

#[test]
fn expert_puzzles_are_sound() {
    check_puzzles(Difficulty::Expert);
}

#[test]
fn master_puzzles_are_sound() {
    check_puzzles(Difficulty::Master);
}

/// A unique rectangle takes for granted that there is one solution, so it must
/// not make a board with several look like a puzzle.
#[test]
fn boards_with_several_solutions_are_not_rated() {
    for seed in 0..20 {
        let givens = *Puzzle::generate_with(Rules::Diagonal, seed, Difficulty::Hard).givens();
        for (pos, _) in givens.filled() {
            let mut board = givens;
            board.set(pos, None);
            if !has_unique_solution(&board) {
                assert_eq!(rate(&board), None, "{board}");
            }
        }
    }
}

/// Swapping two digits in a rectangle that touches a diagonal would break the
/// diagonal, so it proves nothing.
#[test]
fn unique_rectangles_stay_off_the_diagonals() {
    let mut found = 0;
    for seed in 0..60 {
        let puzzle = Puzzle::generate_with(Rules::Diagonal, seed, Difficulty::Master);
        let mut board = *puzzle.givens();
        while !board.is_full() {
            let steps = next_placement(puzzle.givens(), &board).unwrap();
            for step in &steps {
                if step.technique == Technique::UniqueRectangle {
                    found += 1;
                    let on_diagonal = |pos: &Position| {
                        Unit::Diagonal(0).contains(*pos) || Unit::Diagonal(1).contains(*pos)
                    };
                    assert!(!step.cells.iter().any(on_diagonal), "{step:?}");
                }
            }
            let (pos, digit) = steps.last().unwrap().placement().unwrap();
            board.set(pos, Some(digit));
        }
    }
    assert!(found > 0);
}

#[test]
fn games_keep_their_rules() {
    let puzzle = Puzzle::generate_with(Rules::Diagonal, 3, Difficulty::Easy);
    let mut game = Game::new(*puzzle.givens());
    game.fill_notes();
    // A digit placed on a diagonal leaves the notes along it.
    let (pos, digit) = Unit::Diagonal(0)
        .cells()
        .find(|&pos| !game.is_given(pos))
        .map(|pos| (pos, puzzle.solution().get(pos).unwrap()))
        .unwrap();
    game.place(pos, digit).unwrap();
    for other in Unit::Diagonal(0).cells() {
        assert!(!game.notes(other).contains(digit));
    }
    let loaded = Game::load(&game.save()).unwrap();
    assert_eq!(loaded.board(), game.board());
    assert_eq!(loaded.board().rules(), Rules::Diagonal);
    assert_eq!(loaded.save(), game.save());
}

/// Shared seeds must keep working, so changing these strings is a breaking
/// change.
#[test]
fn seeds_are_stable_across_releases() {
    let expected = [
        "X..2...49.3497..56.51.9....8..5.697....14..83.72.....4..34.96..7....8.6.....2473.9",
        "X..............84...819..275.96......25.....691.7.9.......3......1842.......78.13.",
        "X7.92..8.......1.3.....8.7..91..2856.....9......26459...6.7....3.2...3........2...",
        "X..2....9.3.97.....5..9....8..5.697....14...3..2.....4...4.96.......8.6.....2..3.9",
        "X.1..7..3..9.2.1...3..6..9..57439...6.....2...9.....5...6....15...9...3.....4.....",
    ];
    for (difficulty, givens) in Difficulty::ALL.into_iter().zip(expected) {
        let puzzle = Puzzle::generate_with(Rules::Diagonal, 42, difficulty);
        assert_eq!(puzzle.givens().to_string(), givens);
    }
}
