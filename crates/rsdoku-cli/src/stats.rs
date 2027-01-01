//! Counts solved games, best times and days in a row. Follows the same rules as
//! `web/src/stats.ts`.

use std::fmt::{self, Display, Formatter};
use std::io;
use std::path::PathBuf;
use std::time::Duration;

use chrono::NaiveDate;
use rsdoku_core::{Difficulty, Rules};

use crate::save::{self, Details};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Category {
    Level(Difficulty),
    /// Diagonal Sudoku of any level, so it has no best time.
    Diagonal,
    /// Likewise for the 6×6 board.
    Mini,
    Daily,
}

impl Category {
    pub const ALL: [Self; 8] = [
        Self::Level(Difficulty::Easy),
        Self::Level(Difficulty::Normal),
        Self::Level(Difficulty::Hard),
        Self::Level(Difficulty::Expert),
        Self::Level(Difficulty::Master),
        Self::Diagonal,
        Self::Mini,
        Self::Daily,
    ];

    /// What it is called in the file.
    const fn name(self) -> &'static str {
        match self {
            Self::Level(Difficulty::Easy) => "easy",
            Self::Level(Difficulty::Normal) => "normal",
            Self::Level(Difficulty::Hard) => "hard",
            Self::Level(Difficulty::Expert) => "expert",
            Self::Level(Difficulty::Master) => "master",
            Self::Diagonal => "diagonal",
            Self::Mini => "mini",
            Self::Daily => "daily",
        }
    }

    const fn index(self) -> usize {
        match self {
            Self::Level(Difficulty::Easy) => 0,
            Self::Level(Difficulty::Normal) => 1,
            Self::Level(Difficulty::Hard) => 2,
            Self::Level(Difficulty::Expert) => 3,
            Self::Level(Difficulty::Master) => 4,
            Self::Diagonal => 5,
            Self::Mini => 6,
            Self::Daily => 7,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Tally {
    pub solved: u32,
    /// The best time in whole seconds, without hints.
    pub best: Option<Duration>,
}

/// Daily puzzles solved on days in a row, up to and including `last`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Streak {
    last: NaiveDate,
    length: u32,
    longest: u32,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Stats {
    tallies: [Tally; 8],
    streak: Option<Streak>,
}

impl Stats {
    pub const fn tally(&self, category: Category) -> Tally {
        self.tallies[category.index()]
    }

    /// Adds a solved game. Returns whether it beat an earlier best time.
    pub fn add_win(&mut self, rules: Rules, difficulty: Difficulty, details: Details) -> bool {
        let category = if let Some(date) = details.date {
            self.extend_streak(date);
            Category::Daily
        } else {
            match rules {
                Rules::Diagonal => Category::Diagonal,
                Rules::Mini => Category::Mini,
                _ => Category::Level(difficulty),
            }
        };
        let tally = &mut self.tallies[category.index()];
        tally.solved = tally.solved.saturating_add(1);

        let counts = !details.hinted && !matches!(category, Category::Diagonal | Category::Mini);
        let Some(time) = details.time.filter(|_| counts) else {
            return false;
        };
        let time = Duration::from_secs(time.as_secs());
        let before = tally.best;
        if before.is_some_and(|before| before <= time) {
            return false;
        }
        tally.best = Some(time);
        before.is_some()
    }

    fn extend_streak(&mut self, date: NaiveDate) {
        if self.streak.is_some_and(|streak| date <= streak.last) {
            return;
        }
        let length = self.current_streak(date).saturating_add(1);
        self.streak = Some(Streak {
            last: date,
            length,
            longest: self.longest_streak().max(length),
        });
    }

    /// The streak that solving today's puzzle would continue or has continued.
    pub fn current_streak(&self, today: NaiveDate) -> u32 {
        self.streak
            .filter(|streak| streak.last == today || streak.last.succ_opt() == Some(today))
            .map_or(0, |streak| streak.length)
    }

    pub fn longest_streak(&self) -> u32 {
        self.streak.map_or(0, |streak| streak.longest)
    }

    /// Reads what `to_string` wrote.
    fn parse(text: &str) -> Option<Self> {
        let mut stats = Self::default();
        for line in text.lines() {
            let mut words = line.split(' ');
            let name = words.next()?;
            if name == "streak" {
                stats.streak = Some(Streak {
                    last: words.next()?.parse().ok()?,
                    length: words.next()?.parse().ok()?,
                    longest: words.next()?.parse().ok()?,
                });
            } else if let Some(category) = Category::ALL.into_iter().find(|it| it.name() == name) {
                let solved = words.next()?.parse().ok()?;
                let best = match words.next() {
                    Some(seconds) => Some(Duration::from_secs(seconds.parse().ok()?)),
                    None => None,
                };
                stats.tallies[category.index()] = Tally { solved, best };
            }
        }
        Some(stats)
    }
}

impl Display for Stats {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result {
        for category in Category::ALL {
            let Tally { solved, best } = self.tally(category);
            write!(f, "{} {solved}", category.name())?;
            if let Some(best) = best {
                write!(f, " {}", best.as_secs())?;
            }
            writeln!(f)?;
        }
        if let Some(streak) = self.streak {
            let Streak {
                last,
                length,
                longest,
            } = streak;
            writeln!(f, "streak {last} {length} {longest}")?;
        }
        Ok(())
    }
}

pub struct StatsFile {
    path: PathBuf,
}

impl StatsFile {
    pub const fn new(path: PathBuf) -> Self {
        Self { path }
    }

    /// Reads the statistics, which are empty if there is no file. One that
    /// makes no sense is moved, to keep it, and counts as none.
    pub fn load(&self) -> io::Result<Stats> {
        let Some(text) = save::read(&self.path)? else {
            return Ok(Stats::default());
        };
        if let Some(stats) = Stats::parse(&text) {
            return Ok(stats);
        }
        save::set_aside(&self.path)?;
        Ok(Stats::default())
    }

    pub fn store(&self, stats: &Stats) -> io::Result<()> {
        save::replace(&self.path, &stats.to_string())
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

    const HARD: Category = Category::Level(Difficulty::Hard);

    fn date(text: &str) -> NaiveDate {
        text.parse().unwrap()
    }

    fn daily(day: &str) -> Details {
        Details {
            date: Some(date(day)),
            time: Some(Duration::from_secs(60)),
            ..Details::default()
        }
    }

    #[test]
    fn best_times_only_count_without_hints() {
        let mut stats = Stats::default();
        let mut win = |millis: Option<u64>, hinted| {
            let details = Details {
                time: millis.map(Duration::from_millis),
                hinted,
                ..Details::default()
            };
            let is_record = stats.add_win(Rules::Classic, Difficulty::Hard, details);
            (is_record, stats.tally(HARD).best.map(|best| best.as_secs()))
        };
        assert_eq!(win(Some(90_000), true), (false, None));
        assert_eq!(win(None, false), (false, None));
        assert_eq!(win(Some(100_900), false), (false, Some(100)), "the first");
        assert_eq!(win(Some(100_200), false), (false, Some(100)), "a tie");
        assert_eq!(win(Some(80_000), false), (true, Some(80)));
        assert_eq!(stats.tally(HARD).solved, 5);
        assert_eq!(stats.tally(Category::Daily), Tally::default());
    }

    #[test]
    fn streaks_of_daily_puzzles() {
        let mut stats = Stats::default();
        assert_eq!(stats.current_streak(date("2028-03-05")), 0);
        // Over the end of a year and a leap day.
        for day in ["2027-12-31", "2028-01-01"] {
            stats.add_win(Rules::Classic, Difficulty::Normal, daily(day));
        }
        assert_eq!(stats.longest_streak(), 2);
        for day in ["2028-02-28", "2028-02-29", "2028-03-01", "2028-03-01"] {
            stats.add_win(Rules::Classic, Difficulty::Normal, daily(day));
        }
        assert_eq!(stats.longest_streak(), 3);
        assert_eq!(stats.current_streak(date("2028-03-01")), 3);
        assert_eq!(stats.current_streak(date("2028-03-02")), 3, "still open");
        assert_eq!(stats.current_streak(date("2028-03-03")), 0);
        stats.add_win(Rules::Classic, Difficulty::Normal, daily("2028-03-05"));
        assert_eq!(stats.current_streak(date("2028-03-05")), 1);
        assert_eq!(stats.longest_streak(), 3);
        assert_eq!(stats.tally(Category::Daily).solved, 7);
    }

    #[test]
    fn statistics_survive_being_stored() {
        let folder = tempfile::tempdir().unwrap();
        let file = StatsFile::new(folder.path().join("new").join("stats.txt"));
        assert_eq!(file.load().unwrap(), Stats::default());
        let mut stats = Stats::default();
        stats.add_win(Rules::Classic, Difficulty::Normal, daily("2028-03-01"));
        stats.add_win(Rules::Classic, Difficulty::Easy, Details::default());
        let details = Details {
            time: Some(Duration::from_secs(60)),
            ..Details::default()
        };
        stats.add_win(Rules::Diagonal, Difficulty::Easy, details);
        let diagonal = stats.tally(Category::Diagonal);
        assert_eq!((diagonal.solved, diagonal.best), (1, None));
        file.store(&stats).unwrap();
        assert_eq!(file.load().unwrap(), stats);
    }

    #[test]
    fn damaged_statistics_are_kept() {
        for damage in ["easy", "hard -1", "daily 3 soon", "streak 2028-02-30 1 1"] {
            let folder = tempfile::tempdir().unwrap();
            let file = StatsFile::new(folder.path().join("stats.txt"));
            fs::write(&file.path, damage).unwrap();
            assert_eq!(file.load().unwrap(), Stats::default(), "{damage}");
            let kept = fs::read_to_string(folder.path().join("stats.damaged"));
            assert_eq!(kept.unwrap(), damage);
        }
        assert_eq!(Stats::parse("extreme 3 5"), Some(Stats::default()), "later");
    }
}
