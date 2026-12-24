//! Sudoku in the terminal.

mod app;
mod guide;
mod hint;
mod save;
mod ui;

use std::error::Error;
use std::path::PathBuf;
use std::process::ExitCode;

use ratatui::DefaultTerminal;
use ratatui::crossterm::event::{self, Event, KeyEventKind};
use rsdoku_core::{Difficulty, Game, Puzzle};

use crate::app::{Action, App};
use crate::save::{SaveFile, Saved};

const HELP: &str = "\
终端里的数独，提示会讲清楚每一步的理由。

用法：rsdoku [选项]

选项：
  -f, --file <路径>  使用另一个存档文件
  -h, --help         显示帮助
  -V, --version      显示版本

进度会自动保存，下次打开接着玩。游戏里的按键见屏幕右侧。";

enum Command {
    Play { file: Option<PathBuf> },
    Help,
    Version,
}

fn parse_args(args: impl IntoIterator<Item = std::ffi::OsString>) -> Result<Command, String> {
    let mut args = args.into_iter();
    let mut file = None;
    while let Some(arg) = args.next() {
        match arg.to_str() {
            Some("-h" | "--help") => return Ok(Command::Help),
            Some("-V" | "--version") => return Ok(Command::Version),
            Some("-f" | "--file") => {
                let path = args.next().ok_or("--file 后面要写存档文件的路径")?;
                file = Some(PathBuf::from(path));
            }
            _ => return Err(format!("不认识的参数：{}", arg.to_string_lossy())),
        }
    }
    Ok(Command::Play { file })
}

fn main() -> ExitCode {
    let file = match parse_args(std::env::args_os().skip(1)) {
        Ok(Command::Play { file }) => file,
        Ok(Command::Help) => {
            println!("{HELP}");
            return ExitCode::SUCCESS;
        }
        Ok(Command::Version) => {
            println!("rsdoku {}", env!("CARGO_PKG_VERSION"));
            return ExitCode::SUCCESS;
        }
        Err(message) => {
            eprintln!("{message}\n用 rsdoku --help 查看用法");
            return ExitCode::from(2);
        }
    };
    match play(file) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}

fn play(file: Option<PathBuf>) -> Result<(), Box<dyn Error>> {
    let path = file
        .or_else(SaveFile::default_path)
        .ok_or("找不到存放进度的位置，请用 --file 指定存档文件")?;
    let save = SaveFile::new(path.clone());
    let saved = save
        .load()
        .map_err(|error| format!("读不了存档 {}：{error}", path.display()))?;

    let app = match saved {
        Saved::Game(game) => App::new(*game),
        Saved::Nothing => {
            let mut app = App::new(new_game(Difficulty::Easy)?);
            app.message = "第一次玩数独？按 t 看看玩法".to_owned();
            app
        }
        Saved::Damaged(kept) => {
            let mut app = App::new(new_game(Difficulty::Easy)?);
            app.message = format!("上次的进度读不出来，已移到 {}", kept.display());
            app
        }
    };

    let mut terminal =
        ratatui::try_init().map_err(|error| format!("要在终端窗口里运行：{error}"))?;
    let result = run(&mut terminal, app, &save);
    ratatui::restore();
    result
}

fn run(
    terminal: &mut DefaultTerminal,
    mut app: App,
    save: &SaveFile,
) -> Result<(), Box<dyn Error>> {
    loop {
        terminal.draw(|frame| ui::draw(frame, &app))?;
        let Event::Key(key) = event::read()? else {
            continue;
        };
        // Windows also reports when keys are let go.
        if key.kind == KeyEventKind::Release {
            continue;
        }
        match app.on_key(key) {
            Action::None => continue,
            Action::Quit => return Ok(()),
            Action::NewGame(difficulty) => app.start(new_game(difficulty)?),
            Action::Save => {}
        }
        if let Err(error) = save.store(&app.game) {
            app.message = format!("进度没能保存：{error}");
        }
    }
}

fn new_game(difficulty: Difficulty) -> Result<Game, getrandom::Error> {
    let puzzle = Puzzle::generate(getrandom::u64()?, difficulty);
    Ok(Game::new(*puzzle.givens()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(args: &[&str]) -> Result<Command, String> {
        parse_args(args.iter().map(Into::into))
    }

    #[test]
    fn arguments() {
        assert!(matches!(parse(&[]), Ok(Command::Play { file: None })));
        let Ok(Command::Play { file: Some(path) }) = parse(&["-f", "a b.txt"]) else {
            panic!("a file was given");
        };
        assert_eq!(path, PathBuf::from("a b.txt"));
        assert!(matches!(parse(&["--help"]), Ok(Command::Help)));
        assert!(matches!(parse(&["-V"]), Ok(Command::Version)));
        assert!(parse(&["--file"]).is_err());
        assert!(parse(&["what"]).is_err());
    }
}
