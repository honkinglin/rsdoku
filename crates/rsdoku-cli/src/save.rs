//! Keeps the current game in a file.

use std::fs;
use std::io::{self, ErrorKind};
use std::path::PathBuf;

use rsdoku_core::Game;

pub struct SaveFile {
    path: PathBuf,
}

/// What was found in the save file.
pub enum Saved {
    Game(Box<Game>),
    Nothing,
    /// The file made no sense, and was moved here to keep it.
    Damaged(PathBuf),
}

impl SaveFile {
    pub const fn new(path: PathBuf) -> Self {
        Self { path }
    }

    /// The usual place for this user, or `None` if the system has none.
    pub fn default_path() -> Option<PathBuf> {
        Some(dirs::data_dir()?.join("rsdoku").join("game.txt"))
    }

    pub fn load(&self) -> io::Result<Saved> {
        let text = match fs::read(&self.path) {
            Ok(bytes) => String::from_utf8_lossy(&bytes).into_owned(),
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Saved::Nothing),
            Err(error) => return Err(error),
        };
        if let Ok(game) = Game::load(&text) {
            return Ok(Saved::Game(Box::new(game)));
        }
        let kept = self.path.with_extension("damaged");
        fs::rename(&self.path, &kept)?;
        Ok(Saved::Damaged(kept))
    }

    pub fn store(&self, game: &Game) -> io::Result<()> {
        if let Some(folder) = self.path.parent() {
            fs::create_dir_all(folder)?;
        }
        // Written in full before it replaces the old save, so that a crash
        // cannot leave half a file.
        let partial = self.path.with_extension("partial");
        fs::write(&partial, game.save())?;
        fs::rename(&partial, &self.path)
    }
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

        let mut game = game();
        file.store(&game).unwrap();
        game.undo();
        file.store(&game).unwrap();
        let Saved::Game(loaded) = file.load().unwrap() else {
            panic!("the game was just stored");
        };
        assert_eq!(loaded.save(), game.save());
    }

    #[test]
    fn a_damaged_save_is_kept() {
        let folder = tempfile::tempdir().unwrap();
        let file = SaveFile::new(folder.path().join("game.txt"));
        fs::write(&file.path, b"rsdoku1 \xff").unwrap();
        let Saved::Damaged(kept) = file.load().unwrap() else {
            panic!("the save is damaged");
        };
        assert_eq!(fs::read(kept).unwrap(), b"rsdoku1 \xff");
        assert!(matches!(file.load().unwrap(), Saved::Nothing));
    }
}
