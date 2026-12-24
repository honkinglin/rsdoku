# rsdoku

[简体中文](README.zh-CN.md)

Sudoku in Rust, running in the browser through WebAssembly, with hints that
explain their reasoning.

**[Play it online](https://honkinglin.github.io/rsdoku/)** (the interface is in
Chinese)

<p>
  <img src="docs/hint.png" width="560" alt="A hint explains an X-wing and marks it on the board">
  <img src="docs/mobile.png" width="215" alt="The game on a phone">
</p>

- **Hints that teach.** Each one names the technique, explains it step by step
  and marks it on the board.
- **No guessing.** Every puzzle has one solution that logic alone can reach, and
  difficulty depends on the techniques it takes.
- **Daily puzzle and links.** Everyone gets the same puzzle each day, and any
  puzzle can be shared as a link.
- **Pick up where you left off.** Every move is saved in the browser, along with
  the undo history.
- **Keyboard or touch**, with pencil marks, undo, redo and conflict marking.

A terminal version is planned.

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
