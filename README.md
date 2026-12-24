# rsdoku

[简体中文](README.zh-CN.md)

A Sudoku library in Rust, built to be shared by a terminal game and a
WebAssembly web game. Only the core library exists so far; the two games are
planned.

`rsdoku-core` has no runtime dependencies and does no I/O. It provides:

- a puzzle generator whose puzzles always have exactly one solution, and which
  gives the same puzzle for the same seed on every platform
- a solver that can also count solutions
- game state with pencil marks, undo and redo

```rust
use rsdoku_core::{Difficulty, Game, Puzzle};

let puzzle = Puzzle::generate(42, Difficulty::Normal);
let game = Game::new(*puzzle.givens());
println!("{}", game.board());
```

Difficulty currently only sets the number of clues (40, 34 or 28).

## Development

```sh
cargo test
cargo clippy --all-targets
cargo build -p rsdoku-core --target wasm32-unknown-unknown
```

## Acknowledgements

Inspired by [mayerui/sudoku](https://github.com/mayerui/sudoku), a terminal
Sudoku in C++. This is an independent implementation.

## License

Licensed under either of [Apache License 2.0](LICENSE-APACHE) or
[MIT](LICENSE-MIT), at your option. Contributions are accepted under the same
terms.
