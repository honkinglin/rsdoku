//! Prints the puzzles that the website offers to practice a technique:
//!
//! ```sh
//! cargo run --release --example practice_puzzles > web/src/practice-puzzles.json
//! ```
//!
//! Some techniques are the hardest one in so few puzzles that generating one
//! takes seconds. The website starts from these and shuffles them.

use rsdoku_core::{Difficulty, Puzzle, Technique, rate};

const PER_TECHNIQUE: usize = 20;
/// Those with a lesson, apart from singles, which most puzzles are about.
const TECHNIQUES: [Technique; 7] = [
    Technique::LockedCandidates,
    Technique::NakedPair,
    Technique::HiddenPair,
    Technique::XWing,
    Technique::Skyscraper,
    Technique::XyWing,
    Technique::Swordfish,
];

fn main() {
    let lists = TECHNIQUES.map(|technique| {
        let is_hard = Difficulty::Hard.techniques().contains(&technique);
        let difficulty = if is_hard {
            Difficulty::Hard
        } else {
            Difficulty::Expert
        };
        let puzzles: Vec<String> = (0..)
            .map(|seed| Puzzle::generate(seed, difficulty))
            .filter(|puzzle| rate(puzzle.givens()) == Some(technique))
            .take(PER_TECHNIQUE)
            .map(|puzzle| format!("    \"{}\"", puzzle.givens()))
            .collect();
        format!("  \"{technique:?}\": [\n{}\n  ]", puzzles.join(",\n"))
    });
    println!("{{\n{}\n}}", lists.join(",\n"));
}
