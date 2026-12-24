# rsdoku

[简体中文](README.zh-CN.md)

Sudoku in Rust, playable in the browser through WebAssembly. A terminal version
is planned.

The web game has three difficulties, pencil marks, undo and redo, and marks
conflicting digits. Its hints explain why a digit goes where it does.
There is a daily puzzle, and any puzzle can be shared as a link. It works with a keyboard or by touch, and saves your
progress in the browser. Its interface is in Chinese.

| Directory | Contents |
| --- | --- |
| `crates/rsdoku-core` | Board, solver, generator and game state |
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

## Development

The web game needs Node.js 22.12 or later,
[wasm-pack](https://github.com/wasm-bindgen/wasm-pack) and the
`wasm32-unknown-unknown` Rust target.

```sh
cargo test                 # Rust tests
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

## Acknowledgements

Inspired by [mayerui/sudoku](https://github.com/mayerui/sudoku), a terminal
Sudoku in C++. This is an independent implementation.

## License

Licensed under either of [Apache License 2.0](LICENSE-APACHE) or
[MIT](LICENSE-MIT), at your option. Contributions are accepted under the same
terms.
