//! Where puzzles come from: chance, the date, or someone else.

use chrono::{Datelike, Local, NaiveDate};
use rsdoku_core::{Difficulty, Game, Puzzle, Rules};

/// Where the web version is. Its links hold the clues after `#puzzle=`.
const LINK: &str = "https://rsdoku.vercel.app/#puzzle=";

pub fn random(rules: Rules, difficulty: Difficulty) -> Result<Game, getrandom::Error> {
    let puzzle = Puzzle::generate_with(rules, getrandom::u64()?, difficulty);
    Ok(Game::new(*puzzle.givens()))
}

pub fn today() -> NaiveDate {
    Local::now().date_naive()
}

/// The puzzle everyone gets on that date, here and in the browser.
pub fn daily(date: NaiveDate) -> Game {
    let seed = date.year().unsigned_abs() * 10_000 + date.month() * 100 + date.day();
    let puzzle = Puzzle::generate(u64::from(seed), Difficulty::Normal);
    Game::new(*puzzle.givens())
}

/// A link that opens the puzzle, without progress.
pub fn link_to(game: &Game) -> String {
    format!("{LINK}{}", game.givens().to_string().replace('.', "0"))
}

/// Reads a link, or just the 81 digits of a puzzle. `None` unless it has
/// exactly one solution.
pub fn from_link(text: &str) -> Option<Game> {
    let clues = text.split_once("#puzzle=").map_or(text, |(_, clues)| clues);
    let puzzle = Puzzle::from_givens(clues.trim().parse().ok()?)?;
    Some(Game::new(*puzzle.givens()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_daily_puzzle_depends_on_the_date_alone() {
        let date = |day| NaiveDate::from_ymd_opt(2026, 1, day).unwrap();
        let puzzle = Puzzle::generate(20_260_102, Difficulty::Normal);
        assert_eq!(daily(date(2)).givens(), puzzle.givens());
        assert_ne!(daily(date(3)).givens(), puzzle.givens());
    }

    #[test]
    fn links_lead_back_to_the_puzzle() {
        let game = daily(NaiveDate::from_ymd_opt(2026, 1, 2).unwrap());
        let link = link_to(&game);
        assert_eq!(from_link(&link).unwrap().givens(), game.givens());
        let clues = game.givens().to_string();
        assert_eq!(from_link(&clues).unwrap().givens(), game.givens());

        for rules in [Rules::Diagonal, Rules::Mini] {
            let game = random(rules, Difficulty::Easy).unwrap();
            let link = link_to(&game);
            assert_eq!(from_link(&link).unwrap().givens(), game.givens());
        }

        let empty = "0".repeat(81);
        for text in ["", "what", &link[..link.len() - 1], &empty] {
            assert!(from_link(text).is_none(), "{text}");
        }
    }
}
