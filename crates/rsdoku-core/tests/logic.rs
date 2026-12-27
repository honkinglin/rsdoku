use rsdoku_core::{
    Board, Difficulty, Digit, Position, Puzzle, Step, Technique, next_placement, rate, solve,
};

fn board(text: &str) -> Board {
    text.parse().unwrap()
}

/// A valid puzzle with 17 clues that needs far more than these techniques.
const TOO_HARD: &str =
    "8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..";

#[test]
fn full_and_unsolvable_boards_have_no_next_placement() {
    let solution = *Puzzle::generate(1, Difficulty::Easy).solution();
    assert_eq!(next_placement(&solution), None);
    assert_eq!(rate(&solution), None);
    assert_eq!(rate(&Board::EMPTY), None);
    assert_eq!(rate(&board(TOO_HARD)), None);
}

#[test]
fn a_nearly_full_unit_gives_a_hidden_single() {
    let board = board(&format!("12345678.{}", ".".repeat(72)));
    let steps = next_placement(&board).unwrap();
    let [step] = steps.as_slice() else {
        panic!("one step is enough: {steps:?}");
    };
    assert_eq!(step.technique, Technique::HiddenSingle);
    let expected = (Position::new(0, 8).unwrap(), Digit::new(9).unwrap());
    assert_eq!(step.placement(), Some(expected));
}

/// For each technique, a position whose next placement needs it and nothing
/// harder.
const EXAMPLES: [(Technique, &str); 11] = [
    (
        Technique::HiddenSingle,
        ".24..8........9.84..5...7...46...921......6...39.61...57...4...69..325.......53..",
    ),
    (
        Technique::NakedSingle,
        ".24..81...6...9284..5..67...46...921.5....6...39.614..573..48.269..3254.4.2..53..",
    ),
    (
        Technique::LockedCandidates,
        ".24..81...6...9284..5..67...46...921.5....6...39.614..573..48.269..325474.2..53..",
    ),
    (
        Technique::NakedPair,
        "418257693536984127972...58418...9.7..9..7..6.6.75..9..7.1.95....6.713.5..5..2.71.",
    ),
    (
        Technique::HiddenPair,
        ".3958.7611.6..38595789163243.1...59.7948352166...914.39.7.48135.1.3.96....31..9..",
    ),
    (
        Technique::NakedTriple,
        "851796423269384...734152.8.3..64521.14523.8..6...1.53457342...891..6..4.4.6.7....",
    ),
    (
        Technique::HiddenTriple,
        ".8....54.65.3.4728.4..5....3925..614175642839864..32575.64.....418..53..9.7...4.5",
    ),
    (
        Technique::XWing,
        "..3.9..8.95.4.81...2..63495.7.8.49....29.675...9.........68952.295347861.6...13.9",
    ),
    (
        Technique::Skyscraper,
        "184..2...5.9.168426.248..15.....4.9149..215..713695284...163....67.481.33.12...68",
    ),
    (
        Technique::XyWing,
        "782156943149.....6536942..79516.4.72274.1....86372.4..69...1...318.9....42..63...",
    ),
    (
        Technique::Swordfish,
        ".872613...21.937683.67.8.1276...2831.18637.4..5381..7.1..386..7675.2.18383.175...",
    ),
];

#[test]
fn every_technique_is_found_and_sound() {
    for (technique, text) in EXAMPLES {
        let board = board(text);
        let steps = next_placement(&board).unwrap();
        let hardest = steps.iter().map(|step| step.technique).max();
        assert_eq!(hardest, Some(technique));
        check_steps(&steps, &solve(&board).unwrap());
    }
}

/// Plays whole games in which some cells were filled in out of order, checking
/// every step against the known solution.
#[test]
fn every_step_of_every_game_is_sound() {
    for difficulty in Difficulty::ALL {
        for seed in 0..40 {
            let puzzle = Puzzle::generate(seed, difficulty);
            let mut board = *puzzle.givens();
            for index in (seed as usize % 7..81).step_by(23) {
                let pos = Position::from_index(index).unwrap();
                board.set(pos, puzzle.solution().get(pos));
            }
            while !board.is_full() {
                let steps = next_placement(&board).expect("never needs guessing");
                check_steps(&steps, puzzle.solution());
                let (pos, digit) = steps.last().unwrap().placement().unwrap();
                assert_eq!(board.get(pos), None);
                board.set(pos, Some(digit));
            }
        }
    }
}

fn check_steps(steps: &[Step], solution: &Board) {
    let (last, before) = steps.split_last().unwrap();
    let (pos, digit) = last.placement().expect("ends with a placement");
    assert_eq!(solution.get(pos), Some(digit), "{last:?}");

    for step in before {
        assert_eq!(step.placement(), None);
        assert!(!step.removed.is_empty());
        for &(pos, digits) in &step.removed {
            let answer = solution.get(pos).unwrap();
            assert!(!digits.contains(answer), "{step:?} rules out the answer");
        }
    }
}
