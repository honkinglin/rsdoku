use rsdoku_core::{Difficulty, Puzzle, has_unique_solution, solve};

#[test]
fn puzzles_have_one_solution_and_the_promised_clue_count() {
    for difficulty in Difficulty::ALL {
        for seed in (0..200).chain([u64::MAX]) {
            let puzzle = Puzzle::generate(seed, difficulty);
            let context = format!("{difficulty:?} seed {seed}");
            assert!(has_unique_solution(puzzle.givens()), "{context}");
            assert_eq!(
                puzzle.givens().filled().count(),
                difficulty.clues(),
                "{context}"
            );
            assert!(puzzle.solution().is_solved(), "{context}");
            assert_eq!(
                solve(puzzle.givens()).as_ref(),
                Some(puzzle.solution()),
                "{context}"
            );
        }
    }
}

#[test]
fn different_seeds_give_different_puzzles() {
    assert_ne!(
        Puzzle::generate(1, Difficulty::Easy),
        Puzzle::generate(2, Difficulty::Easy)
    );
}

/// Shared seeds must keep working, so changing these strings is a breaking
/// change.
#[test]
fn seeds_are_stable_across_releases() {
    let expected = [
        (
            Difficulty::Easy,
            "..6.123..379.54....2...3.7446.29.5377....8....3...61..9...27.65654.8..1.21.64...3",
        ),
        (
            Difficulty::Normal,
            "..6.123..379.54....2...3.744..29.5.77....8....3...61..9...27.6565..8..1.....4...3",
        ),
        (
            Difficulty::Hard,
            "..6..2...3.9.5.....2...3..44..29.5.77....8....3...61..9...27.65.5..8..1.....4...3",
        ),
    ];
    for (difficulty, givens) in expected {
        assert_eq!(
            Puzzle::generate(42, difficulty).givens().to_string(),
            givens
        );
    }
}
