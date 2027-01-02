# rsdoku

[简体中文](README.zh-CN.md)

Sudoku in Rust, for the browser (through WebAssembly) and the terminal, with
hints that explain their reasoning.

**[Play it online](https://rsdoku.vercel.app/)** or
**[download the terminal version](https://github.com/honkinglin/rsdoku/releases/latest)**

<p>
  <img src="docs/hint.en.png" width="68%" alt="A hint explains an X-wing and marks it on the board">
  <img src="docs/mobile.en.png" width="28%" alt="The game on a phone">
</p>
<p>
  <img src="docs/learn.en.png" width="97%" alt="A lesson with an example and a question to answer">
</p>

- **Hints that teach.** Each one first names the technique and says where to look,
  so that you can find it yourself. If you ask for more, it explains it step by step
  and marks it on the board.
- **Lessons for beginners.** They cover the rules and each technique. In the
  browser, each technique has a worked example and practice that never runs out.
- **A solver that explains.** Stuck on a puzzle from a newspaper or an app? Type
  it into the [solver](https://rsdoku.vercel.app/en/solver/) and follow each step.
- **Puzzles on paper.** [Print](https://rsdoku.vercel.app/en/print/) as many as
  you like at any level, with or without answers.
- **No guessing.** Every puzzle has one solution that logic alone can reach, and
  difficulty depends on the techniques it takes.
- **Daily puzzle and links.** Everyone gets the same puzzle each day, in the
  browser and the terminal, and any puzzle can be shared as a link.
- **Calendar.** In the browser, see which daily puzzles you solved and catch up on
  earlier days.
- **No need to start over.** A hint points out wrong digits and can take you back
  to before the first one.
- **Times and statistics.** See your best times without hints, and how many daily
  puzzles you solved in a row. The browser and the terminal each keep their own.
- **Dark mode** in the browser, following your system or your choice.
- **Works offline.** After the first visit, the web game opens without a network,
  and it can be installed like an app.
- **Notes that keep themselves tidy.** Note all candidates at once, and filling in
  a digit removes the notes it rules out.
- **Pick up where you left off.** Every move is saved, along with the undo
  history.
- **Keyboard or touch**, with pencil marks, undo, redo and conflict marking.
- **Mini Sudoku, 6×6.** Just the digits 1 to 6 and a few minutes, good for
  beginners and children. It is under “Modes” in the browser, and `m` in the new
  game panel of the terminal.
- **Diagonal Sudoku.** Both long diagonals have each digit once, too. It comes in
  all five levels, under “Modes” in the browser, or with `x` in the new game
  panel of the terminal.
- **Practice in whole puzzles.** In the browser, choose a technique and get a
  puzzle that takes it. After a win, see which techniques were needed and have
  the hardest step explained.
- **Colors.** Mark cells in six colors while you work out longer chains.
- **Know what to practice.** The browser version keeps track of the techniques you
  can use alone and those you had explained, and suggests the next lesson.
- **Progress and achievements.** In the browser, see whether you are getting
  faster, earn achievements, and share a result as an image that does not give
  the solution away.
- **Sync, if you like.** Games are saved as you play, in your browser. Sign in
  with GitHub or Google to go on playing on another device, or take them there
  with a backup file, without an account. See
  [what is stored](https://rsdoku.vercel.app/en/privacy/).
- **Your way to play.** In the browser, you can have mistakes marked at once,
  choose the digit before the cells, or hide the clock.
- **English and Chinese**, following the language of your system.

## In the terminal

Download the file for your system from the
[latest release](https://github.com/honkinglin/rsdoku/releases/latest), unpack it
and run `rsdoku` in a terminal. There are builds for macOS, Linux and Windows.
They are not signed, so macOS and Windows may refuse to open them at first; the
release notes say what to do.

Or install it with Rust 1.88 or later:

```sh
cargo install --git https://github.com/honkinglin/rsdoku rsdoku-cli
rsdoku
```

The keys are listed beside the board:

| Key | Action |
| --- | --- |
| Arrows, `hjkl` or `wasd` | Move |
| `1`-`9` | Enter a digit |
| `x` or Backspace | Erase |
| `n` | Switch between digits and notes |
| `f` | Note all candidates |
| `u` / `r` | Undo / redo |
| `?` | Hint |
| `z` | Go back to before a mistake, once a hint has marked it |
| `t` | Rules and techniques |
| `g` | New game (then `m` for 6×6 or `x` for diagonal Sudoku) or daily puzzle |
| `b` | Best times and streak |
| `q` | Quit |

`rsdoku --daily` opens today's puzzle, which does not replace your other game.
`rsdoku --link` prints a link to the puzzle you played last, and
`rsdoku '<link>'` opens one, whether it comes from the terminal or the browser.

The board grows if the window has at least 92 columns and 39 rows. The game is
saved in your user data folder, or in the file given with `--file`, and the
statistics in a file beside it. Use `--lang en` or
`--lang zh` to choose the language.

## Repository

| Directory | Contents |
| --- | --- |
| `crates/rsdoku-core` | Board, solver, generator and game state |
| `crates/rsdoku-cli` | The terminal game |
| `crates/rsdoku-wasm` | JavaScript bindings for the core |
| `web` | The web game, in TypeScript |

## Core library

`rsdoku-core` has no runtime dependencies and does no I/O. It provides:

- a puzzle generator whose puzzles always have exactly one solution, and which
  gives the same puzzle for the same seed on every platform
- a solver that can also count solutions
- a second solver that reasons like a person, used to grade puzzles and explain
  hints
- game state with pencil marks, undo, redo and saving to text

```rust
use rsdoku_core::{Difficulty, Game, Puzzle};

let puzzle = Puzzle::generate(42, Difficulty::Normal);
let game = Game::new(*puzzle.givens());
println!("{}", game.board());
```

Difficulty depends on the reasoning a puzzle takes, and no puzzle needs
guessing:

| Difficulty | Clues | Hardest technique needed |
| --- | --- | --- |
| Easy | 40 | Hidden single |
| Normal | 32 | Naked single |
| Hard | 28 | Locked candidates, pairs, triples or X-wing |
| Expert | 26 | Skyscraper, XY-wing or swordfish |
| Master | 25 | XYZ-wing, unique rectangle, simple coloring or XY-chain |

## Development

The web game needs Node.js 22.18 or later,
[wasm-pack](https://github.com/wasm-bindgen/wasm-pack) and the
`wasm32-unknown-unknown` Rust target.

```sh
cargo test                 # Rust tests
cargo run -p rsdoku-cli    # play in the terminal
cd web
npm install
npm run dev                # play locally
npm run build && npm test  # production build and binding tests
```

`npm run dev` compiles the Rust code once at startup. Run `npm run wasm` after
changing it.

## Deployment

Pushing to `main` publishes the web game to GitHub Pages once CI passes. In a
new repository, first set Settings > Pages > Source to "GitHub Actions".

It can also be hosted on [Vercel](https://vercel.com): import the repository
there, and `vercel.json` takes care of the rest. That build counts visits with
Vercel Web Analytics, once it is enabled for the project.

Signing in only works at rsdoku.vercel.app and on localhost. For a copy of your
own, create a [Supabase](https://supabase.com) project, run
`supabase/schema.sql` in its SQL editor, turn on GitHub or Google sign-in, and
change the addresses in `web/src/cloud.ts` and `web/index.html`.

## Releasing

1. Set the new version in `Cargo.toml` and run `cargo check` to update
   `Cargo.lock`.
2. Add a section named after the version to `CHANGELOG.md`.
3. Once that is on `main` and CI has passed, push a tag such as `v0.1.0`.

The Release workflow then builds the terminal version for macOS, Linux and
Windows, and publishes it on GitHub. Run the workflow by hand to rehearse the
builds without publishing anything.

## Acknowledgements

Inspired by [mayerui/sudoku](https://github.com/mayerui/sudoku), a terminal
Sudoku in C++. This is an independent implementation.

## License

Licensed under either of [Apache License 2.0](LICENSE-APACHE) or
[MIT](LICENSE-MIT), at your option. Contributions are accepted under the same
terms.
