//! Sudoku in the terminal.

mod app;
mod guide;
mod hint;
mod lang;
mod save;
mod ui;

use std::error::Error;
use std::path::PathBuf;
use std::process::ExitCode;

use ratatui::DefaultTerminal;
use ratatui::crossterm::event::{self, Event, KeyEventKind};
use rsdoku_core::{Difficulty, Game, Puzzle};

use crate::app::{Action, App};
use crate::lang::Lang;
use crate::save::{SaveFile, Saved};

const HELP_CHINESE: &str = "\
终端里的数独，提示会讲清楚每一步的理由。

用法：rsdoku [选项]

选项：
  -f, --file <路径>  使用另一个存档文件
  -l, --lang <语言>  界面语言：zh 或 en，默认跟随系统
  -h, --help         显示帮助
  -V, --version      显示版本

进度会自动保存，下次打开接着玩。游戏里的按键见屏幕右侧。";

const HELP_ENGLISH: &str = "\
Sudoku in the terminal, with hints that explain their reasoning.

Usage: rsdoku [options]

Options:
  -f, --file <path>      Use another file to save the game
  -l, --lang <language>  zh or en. The default is the system language
  -h, --help             Show this help
  -V, --version          Show the version

The game is saved after every move, and continues the next time you play. The
keys are listed beside the board.";

enum Command {
    Play { file: Option<PathBuf> },
    Help,
    Version,
}

/// Sets `lang` if an argument asks for it.
fn parse_args(
    args: impl IntoIterator<Item = std::ffi::OsString>,
    lang: &mut Lang,
) -> Result<Command, String> {
    let mut args = args.into_iter();
    let mut file = None;
    while let Some(arg) = args.next() {
        match arg.to_str() {
            Some("-h" | "--help") => return Ok(Command::Help),
            Some("-V" | "--version") => return Ok(Command::Version),
            Some("-f" | "--file") => {
                let path = args.next().ok_or_else(|| {
                    lang.pick("--file 后面要写存档文件的路径", "--file needs a path")
                })?;
                file = Some(PathBuf::from(path));
            }
            Some("-l" | "--lang") => {
                let tag = args.next();
                let chosen = tag.and_then(|tag| Lang::from_tag(tag.to_str()?));
                *lang = chosen.ok_or_else(|| {
                    lang.pick("--lang 后面要写 zh 或 en", "--lang needs zh or en")
                })?;
            }
            _ => {
                let problem = lang.pick("不认识的参数：", "Unknown argument: ");
                return Err(format!("{problem}{}", arg.to_string_lossy()));
            }
        }
    }
    Ok(Command::Play { file })
}

fn main() -> ExitCode {
    let mut lang = Lang::of_system();
    let file = match parse_args(std::env::args_os().skip(1), &mut lang) {
        Ok(Command::Play { file }) => file,
        Ok(Command::Help) => {
            println!("{}", lang.pick(HELP_CHINESE, HELP_ENGLISH));
            return ExitCode::SUCCESS;
        }
        Ok(Command::Version) => {
            println!("rsdoku {}", env!("CARGO_PKG_VERSION"));
            return ExitCode::SUCCESS;
        }
        Err(message) => {
            let help = lang.pick("用 rsdoku --help 查看用法", "See rsdoku --help");
            eprintln!("{message}\n{help}");
            return ExitCode::from(2);
        }
    };
    match play(file, lang) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}

fn play(file: Option<PathBuf>, lang: Lang) -> Result<(), Box<dyn Error>> {
    let path = file.or_else(SaveFile::default_path).ok_or(lang.pick(
        "找不到存放进度的位置，请用 --file 指定存档文件",
        "There is no place to save the game. Choose a file with --file",
    ))?;
    let save = SaveFile::new(path.clone());
    let saved = save.load().map_err(|error| {
        let path = path.display();
        match lang {
            Lang::Chinese => format!("读不了存档 {path}：{error}"),
            Lang::English => format!("Cannot read the saved game {path}: {error}"),
        }
    })?;

    let app = match saved {
        Saved::Game(game) => App::new(*game, lang),
        Saved::Nothing => {
            let mut app = App::new(new_game(Difficulty::Easy)?, lang);
            let welcome = lang.pick(
                "第一次玩数独？按 t 看看玩法",
                "New to Sudoku? Press t for a guide",
            );
            app.message = welcome.to_owned();
            app
        }
        Saved::Damaged(kept) => {
            let mut app = App::new(new_game(Difficulty::Easy)?, lang);
            let problem = lang.pick(
                "上次的进度读不出来，已移到",
                "Your last game could not be read. It is now in",
            );
            app.message = format!("{problem} {}", kept.display());
            app
        }
    };

    let mut terminal = ratatui::try_init().map_err(|error| {
        let problem = lang.pick("要在终端窗口里运行：", "This needs a terminal window: ");
        format!("{problem}{error}")
    })?;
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
            let problem = app.lang.pick("进度没能保存：", "The game was not saved: ");
            app.message = format!("{problem}{error}");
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
        parse_args(args.iter().map(Into::into), &mut Lang::English)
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
        assert!(parse(&["--lang"]).is_err());
        assert!(parse(&["--lang", "xx"]).is_err());

        let mut lang = Lang::English;
        parse_args(["--lang", "zh"].map(Into::into), &mut lang).unwrap();
        assert_eq!(lang, Lang::Chinese);
    }
}
