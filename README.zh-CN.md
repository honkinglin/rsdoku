# rsdoku

[English](README.md)

用 Rust 写的数独，可以在浏览器（通过 WebAssembly）和终端里玩，提示会讲清楚每一步的理由。

**[在线试玩](https://rsdoku.vercel.app/)** 或 **[下载终端版](https://github.com/honkinglin/rsdoku/releases/latest)**

<p>
  <img src="docs/hint.png" width="68%" alt="提示讲解 X-Wing，并在棋盘上标出来">
  <img src="docs/mobile.png" width="28%" alt="手机上的界面">
</p>
<p>
  <img src="docs/learn.png" width="97%" alt="一节课：左边是例子，右边是练习">
</p>

- **提示会教你解题**：先告诉你用什么技巧、往哪儿看，让你自己找；想不出来，再分步讲解，并在棋盘上标出来。
- **新手教程**：讲解规则和每种技巧。网页版的每种技巧都有例题图解，还有做不完的练习。
- **会讲解的解题器**：报纸或别的应用里的题卡住了，输入[解题器](https://rsdoku.vercel.app/zh/solver/)，跟着一步步看。
- **可以打印**：选好难度和数量，[打印](https://rsdoku.vercel.app/zh/print/)出来用笔做，可以附上答案。
- **不用猜**：每道题只有一个解，都能靠推理解出，难度取决于要用到的技巧。
- **每日一题和分享**：同一天大家做同一道题，网页版和终端版也一样。任何题目都可以用链接分享。
- **日历**：网页版会标出哪些天的每日一题做完了，还可以补做以前的。
- **填错不用从头来**：点提示会标出填错的数字，还能一键回到出错之前。
- **计时和战绩**：记录不用提示的最佳用时，以及每日一题连续完成的天数。网页版和终端版各记各的。
- **深色模式**：网页版默认跟随系统，也可以手动切换。
- **断网也能玩**：网页版打开过一次后，没有网络也能打开，还可以像应用一样装到桌面。
- **笔记更省事**：可以一键填入所有候选，填数后会自动清掉相关的笔记。
- **随时接着玩**：每一步都会自动保存，撤销记录也在。
- **键盘和触屏都能操作**：支持笔记、撤销、重做，会标出冲突的数字。
- **6×6 迷你数独**：只用 1 到 6，几分钟一局，适合新手和孩子。网页版在“玩法”里，终端版在新游戏面板里按 `m`。
- **对角线数独**：两条长对角线上，1 到 9 也各出现一次。五个难度都有，网页版在“玩法”里，终端版在新游戏面板里按 `x`。
- **整局练技巧**：网页版可以挑一个技巧，做一整局必须用到它的题；做完能看到这题用到了哪些技巧，还能看最难那一步的讲解。
- **涂色**：可以用六种颜色标记格子，方便理清较长的推理。
- **知道该练什么**：网页版会记下哪些技巧你自己会用、哪些还要看讲解，并推荐接下来学哪一课。
- **趋势、成就和分享图**：网页版能看出自己有没有变快，还有 14 个成就；成绩可以做成图片分享，图上不带答案。
- **同步与备份**：进度随玩随存，留在你的浏览器里。用 GitHub 或 Google 登录后，换设备也能接着玩；不想登录，也可以用备份文件带走。[我们保存什么](https://rsdoku.vercel.app/zh/privacy/)
- **按习惯设置**：网页版可以让填错的数字立即标红、先选数字再点格子，或者隐藏计时。
- **中文和英文界面**：自动跟随系统语言，也可以手动切换。

## 终端版

到[最新版本](https://github.com/honkinglin/rsdoku/releases/latest)下载对应系统的文件，解压后在终端里运行 `rsdoku`。提供 macOS、Linux 和 Windows 版。

程序没有签名，第一次打开时可能会被系统拦截：

- macOS：在解压出的文件夹里运行 `xattr -d com.apple.quarantine rsdoku`
- Windows：点“更多信息”，再点“仍要运行”

也可以用 Rust 1.88 以上安装：

```sh
cargo install --git https://github.com/honkinglin/rsdoku rsdoku-cli
rsdoku
```

| 按键 | 作用 |
| --- | --- |
| 方向键、`hjkl` 或 `wasd` | 移动 |
| `1`-`9` | 填数 |
| `x` 或退格 | 擦除 |
| `n` | 切换填数和笔记 |
| `f` | 填入所有候选 |
| `u` / `r` | 撤销 / 重做 |
| `?` | 提示 |
| `z` | 提示标出错误后，回到出错之前 |
| `t` | 玩法和技巧 |
| `g` | 新游戏（再按 `m` 换成 6×6，按 `x` 换成对角线数独）、每日一题 |
| `b` | 战绩和最佳用时 |
| `q` | 退出 |

`rsdoku --daily` 打开今天的每日一题，不会替换你手头的另一局。`rsdoku --link` 显示上次那道题的分享链接，`rsdoku '<链接>'` 打开别人分享的题目，网页版和终端版的链接通用。

窗口至少有 92 列、39 行时，棋盘会自动放大。进度保存在用户数据目录里，也可以用 `--file` 指定存档文件，战绩存在它旁边的文件里。用 `--lang zh` 或 `--lang en` 可以指定界面语言。

## 目录结构

| 目录 | 内容 |
| --- | --- |
| `crates/rsdoku-core` | 棋盘、求解器、出题器和游戏状态 |
| `crates/rsdoku-cli` | 终端版 |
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
| 专家 | 26 | 摩天楼、XY-Wing 或剑鱼 |
| 大师 | 25 | XYZ-Wing、唯一矩形、染色法或 XY 链 |

## 开发

网页版需要 Node.js 22.18 以上、[wasm-pack](https://github.com/wasm-bindgen/wasm-pack) 和 Rust 的 `wasm32-unknown-unknown` 编译目标。

```sh
cargo test                 # Rust 测试
cargo run -p rsdoku-cli    # 在终端里玩
cd web
npm install
npm run dev                # 本地试玩
npm run build && npm test  # 生产构建和绑定测试
```

`npm run dev` 只在启动时编译一次 Rust 代码，改动后要运行 `npm run wasm`。

## 部署

推送到 `main` 后，CI 通过就会自动发布到 GitHub Pages。新仓库要先把 Settings > Pages > Source 设为 “GitHub Actions”。

也可以部署到 [Vercel](https://vercel.com)：在那里导入仓库即可，构建方式已写在 `vercel.json` 里。这个版本会用 Vercel Web Analytics 统计访问量，要先在项目里开启。

登录只在 rsdoku.vercel.app 和 localhost 上可用。要部署自己的版本，先建一个 [Supabase](https://supabase.com) 项目，在 SQL Editor 里运行 `supabase/schema.sql`，开通 GitHub 或 Google 登录，再改 `web/src/cloud.ts` 和 `web/index.html` 里的地址。

## 发布新版本

1. 在 `Cargo.toml` 里改版本号，运行 `cargo check` 更新 `Cargo.lock`。
2. 在 `CHANGELOG.md` 里加一节，标题是版本号。
3. 改动进入 `main` 并通过 CI 后，推送标签，例如 `v0.1.0`。

Release 工作流会构建 macOS、Linux 和 Windows 的终端版，并发布到 GitHub。手动运行这个工作流只会构建，不会发布，可以用来预演。

## 致谢

灵感来自 C++ 终端数独 [mayerui/sudoku](https://github.com/mayerui/sudoku)，本项目为独立实现。

## 许可证

[Apache License 2.0](LICENSE-APACHE) 或 [MIT](LICENSE-MIT)，任选其一。贡献的代码也按同样的条款授权。
