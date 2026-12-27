//! Keeps a game in a file.

use std::ffi::OsString;
use std::fs;
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use chrono::NaiveDate;
use rsdoku_core::Game;

pub struct SaveFile {
    path: PathBuf,
}

/// What is kept about a game besides its moves.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Details {
    /// The time played, or `None` if the game was begun before times were kept.
    pub time: Option<Duration>,
    /// The day of a daily puzzle.
    pub date: Option<NaiveDate>,
    /// Whether a hint was asked for.
    pub hinted: bool,
    /// Whether the statistics include this game.
    pub counted: bool,
}

impl Details {
    pub const fn new_game() -> Self {
        Self {
            time: Some(Duration::ZERO),
            date: None,
            hinted: false,
            counted: false,
        }
    }
}

/// What was found in the save file.
pub enum Saved {
    Game(Box<Game>, Details),
    Nothing,
    /// The file made no sense, and was moved here to keep it.
    Damaged(PathBuf),
}

impl SaveFile {
    pub const fn new(path: PathBuf) -> Self {
        Self { path }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// The usual place for this user, or `None` if the system has none.
    pub fn default_path() -> Option<PathBuf> {
        Some(dirs::data_dir()?.join("rsdoku").join("game.txt"))
    }

    /// The file for the daily puzzle that goes with this one. For `game.txt`,
    /// it is `game-daily.txt`.
    pub fn daily(&self) -> Self {
        Self::new(self.beside("-daily"))
    }

    /// Where the statistics that go with this file are.
    pub fn stats_path(&self) -> PathBuf {
        self.beside("-stats")
    }

    fn beside(&self, ending: &str) -> PathBuf {
        let mut name = OsString::from(self.path.file_stem().unwrap_or_default());
        name.push(ending);
        if let Some(extension) = self.path.extension() {
            name.push(".");
            name.push(extension);
        }
        self.path.with_file_name(name)
    }

    /// When a game was last stored here, if ever.
    pub fn stored_at(&self) -> Option<SystemTime> {
        fs::metadata(&self.path).ok()?.modified().ok()
    }

    pub fn load(&self) -> io::Result<Saved> {
        let Some(text) = read(&self.path)? else {
            return Ok(Saved::Nothing);
        };
        if let Some((game, details)) = parse(&text) {
            return Ok(Saved::Game(Box::new(game), details));
        }
        Ok(Saved::Damaged(set_aside(&self.path)?))
    }

    pub fn store(&self, game: &Game, details: Details) -> io::Result<()> {
        let mut text = game.save();
        if let Some(time) = details.time {
            text.push_str(&format!("\ntime {}", time.as_secs()));
        }
        if let Some(date) = details.date {
            text.push_str(&format!("\ndate {date}"));
        }
        text.push_str(&format!("\nhinted {}", details.hinted));
        text.push_str(&format!("\ncounted {}", details.counted));
        replace(&self.path, &text)
    }
}

/// The text of a file, or `None` if there is no such file.
pub fn read(path: &Path) -> io::Result<Option<String>> {
    match fs::read(path) {
        Ok(bytes) => Ok(Some(String::from_utf8_lossy(&bytes).into_owned())),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

/// Writes a file and the folder it is in.
pub fn replace(path: &Path, text: &str) -> io::Result<()> {
    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder)?;
    }
    // Written in full before it replaces the old file, so that a crash cannot
    // leave half of one.
    let partial = path.with_extension("partial");
    fs::write(&partial, text)?;
    fs::rename(&partial, path)
}

/// Moves a damaged file out of the way. Returns where it is now.
pub fn set_aside(path: &Path) -> io::Result<PathBuf> {
    let kept = path.with_extension("damaged");
    fs::rename(path, &kept)?;
    Ok(kept)
}

/// Reads the game on the first line, and the details on lines of their own.
fn parse(text: &str) -> Option<(Game, Details)> {
    let mut lines = text.lines();
    let game = Game::load(lines.next()?).ok()?;
    let mut details = Details {
        // Saves from before this was kept do not say, and a best time should
        // be beyond doubt.
        hinted: true,
        ..Details::default()
    };
    for line in lines {
        match line.split_once(' ') {
            Some(("time", seconds)) => {
                details.time = Some(Duration::from_secs(seconds.parse().ok()?));
            }
            Some(("date", date)) => details.date = Some(date.parse().ok()?),
            Some(("hinted", hinted)) => details.hinted = hinted.parse().ok()?,
            Some(("counted", counted)) => details.counted = counted.parse().ok()?,
            // Perhaps from a later version. The game itself is fine.
            _ => {}
        }
    }
    Some((game, details))
}

#[cfg(test)]
mod tests {
    use rsdoku_core::{Difficulty, Digit, Position, Puzzle};

    use super::*;

    fn game() -> Game {
        let mut game = Game::new(*Puzzle::generate(1, Difficulty::Easy).givens());
        let empty = Position::all().find(|&pos| !game.is_given(pos)).unwrap();
        game.place(empty, Digit::new(1).unwrap()).unwrap();
        game
    }

    #[test]
    fn stores_and_loads_a_game_in_a_new_folder() {
        let folder = tempfile::tempdir().unwrap();
        let file = SaveFile::new(folder.path().join("new").join("game.txt"));
        assert!(matches!(file.load().unwrap(), Saved::Nothing));
        assert!(file.stored_at().is_none());

        let mut game = game();
        file.store(&game, Details::default()).unwrap();
        game.undo();
        let details = Details {
            time: Some(Duration::from_secs(75)),
            date: NaiveDate::from_ymd_opt(2026, 1, 2),
            hinted: false,
            counted: true,
        };
        file.store(&game, details).unwrap();
        let Saved::Game(loaded, loaded_details) = file.load().unwrap() else {
            panic!("the game was just stored");
        };
        assert_eq!(loaded.save(), game.save());
        assert_eq!(loaded_details, details);
        assert!(file.stored_at().is_some());
    }

    #[test]
    fn saves_from_earlier_versions_can_be_read() {
        let (_, details) = parse(&game().save()).unwrap();
        assert_eq!(details.time, None);
        let (_, details) = parse(&format!("{}\ntime 75", game().save())).unwrap();
        assert_eq!(details.time, Some(Duration::from_secs(75)));
        assert!(details.hinted, "there may have been hints");
        assert!(!details.counted);
    }

    #[test]
    fn the_daily_puzzle_and_statistics_have_their_own_files() {
        let daily = |path: &str| SaveFile::new(path.into()).daily().path;
        assert_eq!(daily("a/game.txt"), PathBuf::from("a/game-daily.txt"));
        assert_eq!(daily("mine"), PathBuf::from("mine-daily"));
        let stats = SaveFile::new("a/game.txt".into()).stats_path();
        assert_eq!(stats, PathBuf::from("a/game-stats.txt"));
    }

    #[test]
    fn a_damaged_save_is_kept() {
        for damage in [b"rsdoku1 \xff".to_vec(), {
            let mut text = game().save().into_bytes();
            text.extend(b"\ntime soon");
            text
        }] {
            let folder = tempfile::tempdir().unwrap();
            let file = SaveFile::new(folder.path().join("game.txt"));
            fs::write(&file.path, &damage).unwrap();
            let Saved::Damaged(kept) = file.load().unwrap() else {
                panic!("the save is damaged");
            };
            assert_eq!(fs::read(kept).unwrap(), damage);
            assert!(matches!(file.load().unwrap(), Saved::Nothing));
        }
    }
}
