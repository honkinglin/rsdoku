use rsdoku_core::{Board, Position, count_solutions, has_unique_solution, solve};

const PUZZLE: &str =
    "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79";
const SOLUTION: &str =
    "534678912672195348198342567859761423426853791713924856961537284287419635345286179";

fn board(text: &str) -> Board {
    text.parse().unwrap()
}

#[test]
fn solves_a_known_puzzle() {
    assert_eq!(solve(&board(PUZZLE)), Some(board(SOLUTION)));
    assert!(has_unique_solution(&board(PUZZLE)));
}

#[test]
fn solves_hard_puzzles() {
    for text in [
        // 17 clues, the minimum possible.
        "000000010400000000020000000000050407008000300001090000300400200050100000000806000",
        "8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..",
        // Constructed to be slow for naive row-by-row backtracking.
        "..............3.85..1.2.......5.7.....4...1...9.......5......73..2.1........4...9",
    ] {
        let puzzle = board(text);
        let solution = solve(&puzzle).unwrap();
        assert!(solution.is_solved());
        assert!(puzzle.filled().all(|(p, d)| solution.get(p) == Some(d)));
        assert!(has_unique_solution(&puzzle));
    }
}

#[test]
fn counting_stops_at_the_limit() {
    assert_eq!(count_solutions(&Board::EMPTY, 0), 0);
    assert_eq!(count_solutions(&Board::EMPTY, 5), 5);
    assert!(!has_unique_solution(&Board::EMPTY));
    assert_eq!(count_solutions(&board(SOLUTION), 5), 1);
}

#[test]
fn counts_every_solution() {
    // These four cells hold the same two digits crosswise, so once cleared the
    // digits can be swapped.
    let mut cleared = board(SOLUTION);
    for (row, col) in [(0, 3), (0, 4), (3, 3), (3, 4)] {
        cleared.set(Position::new(row, col).unwrap(), None);
    }
    assert_eq!(count_solutions(&cleared, 10), 2);
}

#[test]
fn unsolvable_boards_have_no_solution() {
    // Two 5s in the first row.
    let conflicting = board(&format!("55{}", ".".repeat(79)));
    assert_eq!(solve(&conflicting), None);
    assert_eq!(count_solutions(&conflicting, 2), 0);

    // No conflict yet, but the last cell of the first row has no candidate.
    let stuck = board(&format!("12345678.........9{}", ".".repeat(63)));
    assert_eq!(stuck.conflicts().count(), 0);
    assert_eq!(solve(&stuck), None);
}

#[test]
fn unsolvable_board_that_defeats_simple_search_is_rejected() {
    // Takes several seconds, even optimized, when only the number of candidates
    // per cell guides the search.
    let hard =
        board(".....5.8....6.1.43..........1.5........1.6...3.......553.....61........4.........");
    assert_eq!(hard.conflicts().count(), 0);
    assert_eq!(solve(&hard), None);
}
