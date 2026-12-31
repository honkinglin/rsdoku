use proptest::prelude::*;
use rsdoku_core::{Board, Digit, DigitSet, ParseBoardError, Position, Rules};

const SOLVED: &str =
    "534678912672195348198342567859761423426853791713924856961537284287419635345286179";

fn pos(row: usize, col: usize) -> Position {
    Position::new(row, col).unwrap()
}

fn digit(value: u8) -> Digit {
    Digit::new(value).unwrap()
}

#[test]
fn out_of_range_values_are_rejected() {
    assert_eq!(Digit::new(0), None);
    assert_eq!(Digit::new(10), None);
    assert_eq!(Position::new(9, 0), None);
    assert_eq!(Position::new(0, 9), None);
    assert_eq!(Position::from_index(81), None);
}

#[test]
fn positions_round_trip_and_have_twenty_peers() {
    for (index, pos) in Position::all().enumerate() {
        assert_eq!(pos.index(), index);
        assert_eq!(Rules::Classic.peers(pos).count(), 20);
        assert!(
            Rules::Classic
                .peers(pos)
                .all(|peer| Rules::Classic.peers(peer).any(|p| p == pos))
        );
    }
    assert_eq!(pos(4, 7).box_index(), 5);
}

#[test]
fn digit_set_operations() {
    let mut set = DigitSet::EMPTY;
    set.insert(digit(1));
    set.toggle(digit(9));
    assert_eq!(set.iter().collect::<Vec<_>>(), [digit(1), digit(9)]);
    assert_eq!(set.complement().len(), 7);
    set.toggle(digit(9));
    set.remove(digit(1));
    assert!(set.is_empty());
    assert_eq!(set.complement(), DigitSet::ALL);
}

#[test]
fn parsing_accepts_dots_zeros_and_whitespace() {
    let row = "1.0 000 009\n";
    let board: Board = row.repeat(9).parse().unwrap();
    assert_eq!(board.to_string(), "1.......9".repeat(9));
}

#[test]
fn parsing_reports_errors() {
    assert_eq!("12".parse::<Board>(), Err(ParseBoardError::WrongLength(2)));
    assert_eq!(
        ".".repeat(82).parse::<Board>(),
        Err(ParseBoardError::WrongLength(82))
    );
    assert_eq!(
        "x".parse::<Board>(),
        Err(ParseBoardError::InvalidCharacter('x'))
    );
}

#[test]
fn solved_board_is_recognized() {
    let mut board: Board = SOLVED.parse().unwrap();
    assert!(board.is_solved());

    board.set(pos(0, 0), None);
    assert!(!board.is_solved());
    assert_eq!(
        board.candidates(pos(0, 0)).iter().collect::<Vec<_>>(),
        [digit(5)]
    );
}

#[test]
fn conflicts_are_found_in_rows_columns_and_boxes() {
    for (a, b) in [
        (pos(0, 0), pos(0, 8)),
        (pos(0, 0), pos(8, 0)),
        (pos(0, 0), pos(2, 2)),
    ] {
        let mut board = Board::EMPTY;
        board.set(a, Some(digit(5)));
        board.set(pos(4, 4), Some(digit(5)));
        assert_eq!(board.conflicts().count(), 0);
        board.set(b, Some(digit(5)));
        assert_eq!(board.conflicts().collect::<Vec<_>>(), [a, b]);
    }
}

#[test]
fn full_board_with_conflicts_is_not_solved() {
    let board: Board = "1".repeat(81).parse().unwrap();
    assert!(board.is_full());
    assert!(!board.is_solved());
}

proptest! {
    #[test]
    fn display_and_parse_round_trip(text in "[1-9.]{81}") {
        let board: Board = text.parse().unwrap();
        prop_assert_eq!(board.to_string(), text);
    }

    #[test]
    fn parsing_never_panics(text in any::<String>()) {
        let _ = text.parse::<Board>();
    }
}
