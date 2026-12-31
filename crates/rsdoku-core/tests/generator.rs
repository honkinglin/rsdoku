use rsdoku_core::{Board, Difficulty, Puzzle, Rules, has_unique_solution, rate, solve};

fn check_puzzles(difficulty: Difficulty) {
    for seed in (0..60).chain([u64::MAX]) {
        let puzzle = Puzzle::generate(seed, difficulty);
        let givens = puzzle.givens();
        let context = format!("{difficulty:?} seed {seed}");
        assert!(has_unique_solution(givens), "{context}");
        assert_eq!(
            givens.filled().count(),
            difficulty.clues(Rules::Classic),
            "{context}"
        );
        let rating = rate(givens).expect("solvable without guessing");
        assert!(difficulty.techniques().contains(&rating), "{context}");
        assert_eq!(Difficulty::of(givens), difficulty, "{context}");
        assert_eq!(Puzzle::from_givens(*givens).as_ref(), Some(&puzzle));
        assert!(puzzle.solution().is_solved(), "{context}");
        assert_eq!(solve(givens).as_ref(), Some(puzzle.solution()), "{context}");
    }
}

// One test per difficulty, so that they run in parallel.
#[test]
fn easy_puzzles_are_unique_and_easy() {
    check_puzzles(Difficulty::Easy);
}

#[test]
fn normal_puzzles_are_unique_and_normal() {
    check_puzzles(Difficulty::Normal);
}

#[test]
fn hard_puzzles_are_unique_and_hard() {
    check_puzzles(Difficulty::Hard);
}

#[test]
fn expert_puzzles_are_unique_and_expert() {
    check_puzzles(Difficulty::Expert);
}

#[test]
fn master_puzzles_are_unique_and_master() {
    check_puzzles(Difficulty::Master);
}

#[test]
fn clues_without_exactly_one_solution_are_rejected() {
    assert_eq!(Puzzle::from_givens(Board::EMPTY), None);
    let conflicting: Board = format!("55{}", ".".repeat(79)).parse().unwrap();
    assert_eq!(Puzzle::from_givens(conflicting), None);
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
            ".95...1.6.......2.1234...5..3...58...128.9.4..8.3...65.....2.177.....5.225....6.9",
        ),
        (
            Difficulty::Hard,
            "..7....6.....7.1......98....845.7..6.7.....536.54...8..........76....345.9.3.58.1",
        ),
        (
            Difficulty::Expert,
            ".......36.9.6.2...3....7...48.59......9.86.........3..1.8...9..9.6.2.85.73.....4.",
        ),
        (
            Difficulty::Master,
            "...9..6.1..7.28.5..5....23.....4.598......3......56.7..........2...1.7..1.4..7..3",
        ),
    ];
    for (difficulty, givens) in expected {
        assert_eq!(
            Puzzle::generate(42, difficulty).givens().to_string(),
            givens
        );
    }
}
