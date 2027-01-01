//! Sudoku in the terminal.

mod app;
mod guide;
mod hint;
mod lang;
mod puzzle;
mod save;
mod stats;
mod ui;

use std::error::Error;
use std::io;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::time::{Duration, Instant};

use ratatui::DefaultTerminal;
use ratatui::crossterm::event::{self, DisableFocusChange, EnableFocusChange, Event, KeyEventKind};
use ratatui::crossterm::execute;
use rsdoku_core::{Difficulty, Game, Rules};

use crate::app::{Action, App, Panel};
use crate::lang::Lang;
use crate::save::{Details, SaveFile, Saved};
use crate::stats::StatsFile;

const HELP_CHINESE: &str = "\
终端里的数独，提示会讲清楚每一步的理由。

用法：rsdoku [选项] [题目]

题目可以是网页版的分享链接，也可以是 81 个数字，空格写 0。
对角线数独在最前面加一个 X。6×6 数独是 M 加 36 个数字。

选项：
  -d, --daily        打开今天的每日一题，和网页版是同一道
      --link         显示上次那道题的分享链接，不打开游戏
  -f, --file <路径>  使用另一个存档文件
  -l, --lang <语言>  界面语言：zh 或 en，默认跟随系统
  -h, --help         显示帮助
  -V, --version      显示版本

进度会自动保存，下次打开接着玩。游戏里的按键见屏幕右侧。";

const HELP_ENGLISH: &str = "\
Sudoku in the terminal, with hints that explain their reasoning.

Usage: rsdoku [options] [puzzle]

The puzzle can be a link from the web version, or 81 digits with 0 for empty
cells. An X before them stands for diagonal Sudoku. A 6×6 puzzle is an M and
36 digits.

Options:
  -d, --daily            Open today's puzzle, the same as in the browser
      --link             Print a link to the last puzzle instead of playing
  -f, --file <path>      Use another file to save the game
  -l, --lang <language>  zh or en. The default is the system language
  -h, --help             Show this help
  -V, --version          Show the version

The game is saved after every move, and continues the next time you play. The
keys are listed beside the board.";

enum Command {
    Play {
        file: Option<PathBuf>,
        start: Start,
    },
    /// Print a link to the puzzle.
    Link {
        file: Option<PathBuf>,
    },
    Help,
    Version,
}

/// The game to open first.
enum Start {
    /// The one played last.
    Resume,
    Daily,
    Shared(Box<Game>),
}

/// Sets `lang` if an argument asks for it.
fn parse_args(
    args: impl IntoIterator<Item = std::ffi::OsString>,
    lang: &mut Lang,
) -> Result<Command, String> {
    let mut args = args.into_iter();
    let mut file = None;
    let mut start = Start::Resume;
    let mut link = false;
    while let Some(arg) = args.next() {
        match arg.to_str() {
            Some("-h" | "--help") => return Ok(Command::Help),
            Some("-V" | "--version") => return Ok(Command::Version),
            Some("-d" | "--daily") => start = Start::Daily,
            Some("--link") => link = true,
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
            Some(text) if !text.starts_with('-') => {
                let game = puzzle::from_link(text).ok_or_else(|| {
                    let problem = lang.pick(
                        "这不是分享链接，或者题目不完整、有误：",
                        "Not a link to a puzzle, or the puzzle is incomplete or invalid: ",
                    );
                    format!("{problem}{text}")
                })?;
                start = Start::Shared(Box::new(game));
            }
            _ => {
                let problem = lang.pick("不认识的参数：", "Unknown argument: ");
                return Err(format!("{problem}{}", arg.to_string_lossy()));
            }
        }
    }
    Ok(if link {
        Command::Link { file }
    } else {
        Command::Play { file, start }
    })
}

fn main() -> ExitCode {
    let mut lang = Lang::of_system();
    let result = match parse_args(std::env::args_os().skip(1), &mut lang) {
        Ok(Command::Play { file, start }) => play(file, start, lang),
        Ok(Command::Link { file }) => print_link(file, lang),
        Ok(Command::Help) => {
            println!("{}", lang.pick(HELP_CHINESE, HELP_ENGLISH));
            Ok(())
        }
        Ok(Command::Version) => {
            println!("rsdoku {}", env!("CARGO_PKG_VERSION"));
            Ok(())
        }
        Err(message) => {
            let help = lang.pick("用 rsdoku --help 查看用法", "See rsdoku --help");
            eprintln!("{message}\n{help}");
            return ExitCode::from(2);
        }
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}

fn play(file: Option<PathBuf>, start: Start, lang: Lang) -> Result<(), Box<dyn Error>> {
    let saves = Saves::new(file, lang)?;
    let app = match start {
        Start::Daily => saves.open_daily(lang)?,
        Start::Resume => saves.resume(lang)?,
        Start::Shared(shared) => {
            let mut app = saves.open_free(lang)?;
            let same = app.game.givens() == shared.givens();
            let unfinished = (app.game.can_undo() || app.game.can_redo()) && !app.game.is_solved();
            if !same && unfinished {
                app.panel = Panel::Shared(shared);
            } else if !same {
                let message = std::mem::take(&mut app.message);
                app.start(*shared, Details::new_game());
                app.message = message;
            }
            app
        }
    };

    let mut terminal = ratatui::try_init().map_err(|error| {
        let problem = lang.pick("要在终端窗口里运行：", "This needs a terminal window: ");
        format!("{problem}{error}")
    })?;
    // Stops the clock while another window is in front. Terminals that cannot
    // tell ignore this.
    let _ = execute!(io::stdout(), EnableFocusChange);
    let result = run(&mut terminal, app, &saves);
    let _ = execute!(io::stdout(), DisableFocusChange);
    ratatui::restore();
    result
}

fn print_link(file: Option<PathBuf>, lang: Lang) -> Result<(), Box<dyn Error>> {
    let saves = Saves::new(file, lang)?;
    let file = saves.last_played();
    let Saved::Game(game, _) = saves.load(file, lang)? else {
        return Err(lang
            .pick("还没有可以分享的题目", "There is no puzzle to share yet")
            .into());
    };
    println!("{}", puzzle::link_to(&game));
    Ok(())
}

/// The daily puzzle is kept apart, so that it does not replace another game.
struct Saves {
    free: SaveFile,
    daily: SaveFile,
    stats: StatsFile,
}

impl Saves {
    fn new(file: Option<PathBuf>, lang: Lang) -> Result<Self, Box<dyn Error>> {
        let path = file.or_else(SaveFile::default_path).ok_or(lang.pick(
            "找不到存放进度的位置，请用 --file 指定存档文件",
            "There is no place to save the game. Choose a file with --file",
        ))?;
        let free = SaveFile::new(path);
        let daily = free.daily();
        let stats = StatsFile::new(free.stats_path());
        Ok(Self { free, daily, stats })
    }

    fn last_played(&self) -> &SaveFile {
        if self.daily.stored_at() > self.free.stored_at() {
            &self.daily
        } else {
            &self.free
        }
    }

    fn load(&self, file: &SaveFile, lang: Lang) -> Result<Saved, Box<dyn Error>> {
        file.load().map_err(|error| {
            let path = file.path().display();
            let message = match lang {
                Lang::Chinese => format!("读不了存档 {path}：{error}"),
                Lang::English => format!("Cannot read the saved game {path}: {error}"),
            };
            message.into()
        })
    }

    fn store(&self, app: &App) -> io::Result<()> {
        let file = match app.details.date {
            Some(_) => &self.daily,
            None => &self.free,
        };
        file.store(&app.game, app.details)
    }

    /// Adds the game to the statistics if it has just been solved, and has the
    /// app tell about it.
    fn count_win(&self, app: &mut App) -> io::Result<()> {
        if !app.game.is_solved() || app.details.counted {
            return Ok(());
        }
        // Read again each time, as another window may have changed them.
        let mut stats = self.stats.load()?;
        let is_record = stats.add_win(app.game.givens().rules(), app.difficulty, app.details);
        self.stats.store(&stats)?;
        app.details.counted = true;

        let days = app
            .details
            .date
            .map_or(0, |date| stats.current_streak(date));
        if is_record {
            app.message = app.lang.pick("新纪录！", "A new best time!").to_owned();
        } else if days > 1 {
            app.message = match app.lang {
                Lang::Chinese => format!("每日一题连续 {days} 天"),
                Lang::English => format!("{days} daily puzzles in a row"),
            };
        }
        Ok(())
    }

    fn resume(&self, lang: Lang) -> Result<App, Box<dyn Error>> {
        if std::ptr::eq(self.last_played(), &self.daily)
            && let Saved::Game(game, details) = self.load(&self.daily, lang)?
            && details.date.is_some()
        {
            return Ok(App::new(*game, details, lang));
        }
        self.open_free(lang)
    }

    /// Opens the game that is not a daily puzzle, or a new one.
    fn open_free(&self, lang: Lang) -> Result<App, Box<dyn Error>> {
        let message = match self.load(&self.free, lang)? {
            Saved::Game(game, details) => {
                // A date would send it to the other file.
                let details = Details {
                    date: None,
                    ..details
                };
                return Ok(App::new(*game, details, lang));
            }
            Saved::Nothing => lang
                .pick(
                    "第一次玩数独？按 t 看看玩法",
                    "New to Sudoku? Press t for a guide",
                )
                .to_owned(),
            Saved::Damaged(kept) => damage_report(&kept, lang),
        };
        let game = puzzle::random(Rules::Classic, Difficulty::Easy)?;
        let mut app = App::new(game, Details::new_game(), lang);
        app.message = message;
        Ok(app)
    }

    /// Opens today's puzzle, with any progress made on it.
    fn open_daily(&self, lang: Lang) -> Result<App, Box<dyn Error>> {
        let today = puzzle::today();
        let message = match self.load(&self.daily, lang)? {
            Saved::Game(game, details) if details.date == Some(today) => {
                return Ok(App::new(*game, details, lang));
            }
            Saved::Damaged(kept) => damage_report(&kept, lang),
            _ => String::new(),
        };
        let details = Details {
            date: Some(today),
            ..Details::new_game()
        };
        let mut app = App::new(puzzle::daily(today), details, lang);
        app.message = message;
        Ok(app)
    }
}

fn damage_report(kept: &Path, lang: Lang) -> String {
    let problem = lang.pick(
        "上次的进度读不出来，已移到",
        "Your last game could not be read. It is now in",
    );
    format!("{problem} {}", kept.display())
}

fn run(terminal: &mut DefaultTerminal, mut app: App, saves: &Saves) -> Result<(), Box<dyn Error>> {
    const SECOND: Duration = Duration::from_secs(1);
    let mut last = Instant::now();
    loop {
        terminal.draw(|frame| ui::draw(frame, &app))?;
        // Wake up when the clock is due to change.
        let part = app.details.time.unwrap_or_default().subsec_nanos();
        let has_event = event::poll(SECOND - Duration::from_nanos(part.into()))?;
        let now = Instant::now();
        // A longer gap means that the computer was asleep.
        app.tick((now - last).min(2 * SECOND));
        last = now;
        if !has_event {
            continue;
        }

        let key = match event::read()? {
            // Windows also reports when keys are let go.
            Event::Key(key) if key.kind != KeyEventKind::Release => key,
            Event::FocusLost => {
                app.focused = false;
                continue;
            }
            Event::FocusGained => {
                app.focused = true;
                continue;
            }
            _ => continue,
        };
        let action = app.on_key(key);
        if action == Action::None {
            continue;
        }
        let lang = app.lang;
        if action == Action::Save
            && let Err(error) = saves.count_win(&mut app)
        {
            app.message = stats_problem(&error, lang);
        }
        // Moves were stored as they were made, but the time was not.
        let stored = saves.store(&app);
        match action {
            Action::None | Action::Save => {}
            Action::Quit => {
                return stored.map_err(|error| store_problem(&error, lang).into());
            }
            Action::NewGame(rules, difficulty) => {
                app.start(puzzle::random(rules, difficulty)?, Details::new_game());
            }
            Action::Daily => app = saves.open_daily(lang)?,
            Action::Back => app = saves.open_free(lang)?,
            Action::Stats => match saves.stats.load() {
                Ok(stats) => {
                    let streak = stats.current_streak(puzzle::today());
                    app.panel = Panel::Stats { stats, streak };
                }
                Err(error) => app.message = stats_problem(&error, lang),
            },
        }
        if !matches!(action, Action::Save | Action::Stats)
            && let Err(error) = saves.store(&app)
        {
            app.message = store_problem(&error, lang);
        }
        if let Err(error) = stored {
            app.message = store_problem(&error, lang);
        }
    }
}

fn stats_problem(error: &io::Error, lang: Lang) -> String {
    let problem = lang.pick(
        "战绩读不了或没能保存：",
        "The statistics could not be read or saved: ",
    );
    format!("{problem}{error}")
}

fn store_problem(error: &io::Error, lang: Lang) -> String {
    let problem = lang.pick("进度没能保存：", "The game was not saved: ");
    format!("{problem}{error}")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::stats::Category;

    fn parse(args: &[&str]) -> Result<Command, String> {
        parse_args(args.iter().map(Into::into), &mut Lang::English)
    }

    #[test]
    fn arguments() {
        assert!(matches!(
            parse(&[]),
            Ok(Command::Play {
                file: None,
                start: Start::Resume
            })
        ));
        assert!(matches!(
            parse(&["--daily"]),
            Ok(Command::Play {
                start: Start::Daily,
                ..
            })
        ));
        assert!(matches!(parse(&["--link"]), Ok(Command::Link { .. })));
        let link = puzzle::link_to(&puzzle::daily(puzzle::today()));
        assert!(matches!(
            parse(&[&link]),
            Ok(Command::Play {
                start: Start::Shared(_),
                ..
            })
        ));
        let Ok(Command::Play {
            file: Some(path), ..
        }) = parse(&["-f", "a b.txt"])
        else {
            panic!("a file was given");
        };
        assert_eq!(path, PathBuf::from("a b.txt"));
        assert!(matches!(parse(&["--help"]), Ok(Command::Help)));
        assert!(matches!(parse(&["-V"]), Ok(Command::Version)));
        assert!(parse(&["--file"]).is_err());
        assert!(parse(&["what"]).is_err());
        assert!(parse(&["--what"]).is_err());
        assert!(parse(&["--lang"]).is_err());
        assert!(parse(&["--lang", "xx"]).is_err());

        let mut lang = Lang::English;
        parse_args(["--lang", "zh"].map(Into::into), &mut lang).unwrap();
        assert_eq!(lang, Lang::Chinese);
    }

    #[test]
    fn a_solved_game_counts_once() {
        let lang = Lang::English;
        let folder = tempfile::tempdir().unwrap();
        let saves = Saves::new(Some(folder.path().join("game.txt")), lang).unwrap();
        let solve = |app: &mut App| {
            for (pos, digit) in rsdoku_core::solve(app.game.givens()).unwrap().filled() {
                let _ = app.game.place(pos, digit);
            }
        };

        // Yesterday's puzzle was solved too.
        let mut app = saves.open_daily(lang).unwrap();
        let today = app.details.date;
        app.details.date = today.and_then(|date| date.pred_opt());
        saves.count_win(&mut app).unwrap();
        assert!(!app.details.counted, "not solved yet");
        app.details.time = Some(Duration::from_secs(90));
        solve(&mut app);
        saves.count_win(&mut app).unwrap();
        assert_eq!(app.message, "");

        let mut app = saves.open_daily(lang).unwrap();
        app.details.time = Some(Duration::from_secs(100));
        solve(&mut app);
        saves.count_win(&mut app).unwrap();
        assert_eq!(app.message, "2 daily puzzles in a row");
        saves.store(&app).unwrap();

        // Neither undoing the last move nor opening the game again repeats it.
        let mut app = saves.open_daily(lang).unwrap();
        app.game.undo();
        app.game.redo();
        saves.count_win(&mut app).unwrap();
        let stats = saves.stats.load().unwrap();
        let tally = stats.tally(Category::Daily);
        assert_eq!(
            (tally.solved, tally.best),
            (2, Some(Duration::from_secs(90)))
        );

        let mut app = saves.open_free(lang).unwrap();
        for (seconds, message) in [(50, ""), (40, "A new best time!")] {
            app.start(Game::new(*app.game.givens()), Details::new_game());
            app.details.time = Some(Duration::from_secs(seconds));
            solve(&mut app);
            saves.count_win(&mut app).unwrap();
            assert_eq!(app.message, message);
        }
    }

    #[test]
    fn the_daily_puzzle_leaves_the_other_game_alone() {
        let lang = Lang::English;
        let folder = tempfile::tempdir().unwrap();
        let saves = Saves::new(Some(folder.path().join("game.txt")), lang).unwrap();
        let free = saves.resume(lang).unwrap();
        saves.store(&free).unwrap();

        let mut daily = saves.open_daily(lang).unwrap();
        daily.game.fill_notes();
        // Some file systems only tell times apart if they are a bit apart.
        std::thread::sleep(Duration::from_millis(20));
        saves.store(&daily).unwrap();
        let resumed = saves.resume(lang).unwrap();
        assert_eq!(resumed.game.save(), daily.game.save());
        assert_eq!(resumed.details, daily.details);
        let reopened = saves.open_daily(lang).unwrap();
        assert_eq!(reopened.game.save(), daily.game.save());

        let back = saves.open_free(lang).unwrap();
        assert_eq!(back.game.save(), free.game.save());

        // One from another day makes way for today's.
        daily.details.date = chrono::NaiveDate::from_ymd_opt(2026, 1, 2);
        saves.store(&daily).unwrap();
        assert!(!saves.open_daily(lang).unwrap().game.can_undo());
    }
}
