# rsdoku

[English](README.md)

用 Rust 写的数独，通过 WebAssembly 在浏览器里玩。终端版还在计划中。

网页版有三档难度，支持笔记、撤销和重做，会标出冲突的数字。提示会讲清楚某个数字为什么填在那里。每天有一道每日一题，任何题目都可以用链接分享。键盘和触屏都能操作，进度自动保存在浏览器里。

| 目录 | 内容 |
| --- | --- |
| `crates/rsdoku-core` | 棋盘、求解器、出题器和游戏状态 |
| `crates/rsdoku-wasm` | 核心库的 JavaScript 绑定 |
| `web` | 网页版，使用 TypeScript |

## 核心库

`rsdoku-core` 没有运行时依赖，也不做任何 IO，提供：

- 出题器：每道题都有且只有一个解，同一个种子在任何平台上都得到同一道题
- 求解器：也可以统计解的个数
- 技巧求解器：像人一样一步步推理，用来给题目评级和讲解提示
- 游戏状态：支持笔记、撤销、重做，可以保存为文本

```rust
use rsdoku_core::{Difficulty, Game, Puzzle};

let puzzle = Puzzle::generate(42, Difficulty::Normal);
let game = Game::new(*puzzle.givens());
println!("{}", game.board());
```

难度取决于解题要用到的技巧，所有题目都不需要猜：

| 难度 | 已知数 | 最难要用到的技巧 |
| --- | --- | --- |
| 简单 | 40 | 唯一位置 |
| 普通 | 32 | 唯一数字 |
| 困难 | 28 | 区块排除、数对、三数组或 X-Wing |

## 开发

网页版需要 Node.js 22.12 以上、[wasm-pack](https://github.com/wasm-bindgen/wasm-pack) 和 Rust 的 `wasm32-unknown-unknown` 编译目标。

```sh
cargo test                 # Rust 测试
cd web
npm install
npm run dev                # 本地试玩
npm run build && npm test  # 生产构建和绑定测试
```

`npm run dev` 只在启动时编译一次 Rust 代码，改动后要运行 `npm run wasm`。

## 部署

推送到 `main` 后，CI 通过就会自动发布到 GitHub Pages。新仓库要先把 Settings > Pages > Source 设为 “GitHub Actions”。

## 致谢

灵感来自 C++ 终端数独 [mayerui/sudoku](https://github.com/mayerui/sudoku)，本项目为独立实现。

## 许可证

[Apache License 2.0](LICENSE-APACHE) 或 [MIT](LICENSE-MIT)，任选其一。贡献的代码也按同样的条款授权。
