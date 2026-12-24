# rsdoku

[English](README.md)

用 Rust 写的数独库，供终端版和 WebAssembly 网页版共用。目前只有核心库，两个游戏界面还在计划中。

`rsdoku-core` 没有运行时依赖，也不做任何 IO，提供：

- 出题器：每道题都有且只有一个解，同一个种子在任何平台上都得到同一道题
- 求解器：也可以统计解的个数
- 游戏状态：支持笔记、撤销和重做

```rust
use rsdoku_core::{Difficulty, Game, Puzzle};

let puzzle = Puzzle::generate(42, Difficulty::Normal);
let game = Game::new(*puzzle.givens());
println!("{}", game.board());
```

目前难度只决定提示数的多少（40、34 或 28 个）。

## 开发

```sh
cargo test
cargo clippy --all-targets
cargo build -p rsdoku-core --target wasm32-unknown-unknown
```

## 致谢

灵感来自 C++ 终端数独 [mayerui/sudoku](https://github.com/mayerui/sudoku)，本项目为独立实现。

## 许可证

[Apache License 2.0](LICENSE-APACHE) 或 [MIT](LICENSE-MIT)，任选其一。贡献的代码也按同样的条款授权。
