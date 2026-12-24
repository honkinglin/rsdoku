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
            "..9..716..4..6897.76....248.31.8..979.76.1...6...73.2.2.85.6...495..2.8..168.9...",
        ),
        (
            Difficulty::Normal,
            "..9..716..4..6897.76....2.8.31.8..9.9....1...6...73.2.2.8..6...49...2.8..168.9...",
        ),
        (
            Difficulty::Hard,
            "......16..4..6897.76....2.8.31.8....9....1...6...7..2.2....6...49...2.8...68.9...",
        ),
    ];
    for (difficulty, givens) in expected {
        assert_eq!(
            Puzzle::generate(42, difficulty).givens().to_string(),
            givens
        );
    }
}
