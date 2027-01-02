# Changelog

## Unreleased

- The website keeps track of the techniques you can use alone. The statistics
  list them under “Skills”, along with what to learn or practice next. Three
  puzzles in a row without an explanation count as knowing one. It is part of
  backups and of syncing.
- Hints come in two stages, in the browser and the terminal. The first names the
  technique and says where to look, and leaves the rest to you. “Show me”, or
  asking again, explains the step as before.
- When a hint finds mistakes, one click goes back to before the first of them, or
  `z` in the terminal. Redo brings the moves back. The library has
  `Game::undo_mistakes` for it.
- A pause button in the browser, or `P`, stops the clock and hides the board.
- Mini Sudoku on a board of 6×6, with the digits 1 to 6. It only takes a few
  minutes and is a good first puzzle. It comes in all five levels, in the browser
  under “Modes” and in the terminal with `m` in the new game panel, with hints, a
  lesson, statistics, the solver and printing. As text, such a puzzle is an `M`
  and 36 digits.
- Diagonal Sudoku, where both long diagonals have each digit once, too. It comes
  in all five levels, in the browser under “Modes” and in the terminal with `x`
  in the new game panel. Hints use the diagonals, games and statistics are kept
  apart from the others, and there is a lesson with practice. The solver and
  printing know the rule as well. As text, such a puzzle starts with an `X`,
  which earlier versions refuse to open. Seeds give the same classic puzzles as
  before.
- In the library, a `Board` has `Rules`, which list its cells, its units and the
  peers of a cell. They replace `Unit::all` and `Position::peers`.
- A fifth difficulty, master, which takes an XYZ-wing, a unique rectangle, simple
  coloring or an XY-chain. Hints explain all four, and the website draws a line
  along chains. Each has a lesson and puzzles to practice on the website, and a
  page in the terminal guide. Puzzles from elsewhere that are too hard to
  explain now count as master.
- In the library, `next_placement` also takes the clues of the puzzle.
- A new layout for the website, with pages for playing, the daily puzzle and
  learning. Levels are above the board, keys show how many of each digit are
  left, and there is a result at the end.
- Lessons to work through instead of a single guide. All but one have practice,
  with as many questions as you like, and hints link to the lesson on their
  technique.
- Every lesson has a page of its own in each language, for search engines to
  find and for sharing with a preview. Old links to lessons lead there.
- A solver on the website. Type in or paste a puzzle from elsewhere to see each
  step explained, or just the answer. It says so if the puzzle has a mistake.
- Puzzles to print from the website, one to six on a page, with the answers on
  pages of their own.
- The website loads faster on a first visit, and pages no longer jump while they
  do. Wrong addresses lead to a page that helps you on.
- A calendar of daily puzzles on the website. It marks the days you solved and
  opens earlier ones, which do not count towards days in a row.
- Practice a technique in a whole puzzle that takes it and nothing harder, from
  “Modes” above the board or from its lesson.
- After a win on the website, see which techniques the puzzle took, and its
  hardest step explained in the solver.
- See on the website how your times develop, with the last 30 games of each level
  in a chart, and earn 14 achievements for playing and learning. Both stay in
  the browser and are part of backups.
- Share an image of a result or an achievement. The puzzle is on it, but not the
  solution.
- Color cells on the website, to keep track of longer chains of reasoning.
- Sign in with GitHub or Google at <https://rsdoku.vercel.app> to keep games,
  statistics, achievements and settings in sync between devices. Nobody has to:
  without an account, everything stays in the browser as before. You can delete
  your account and its data at any time, and a privacy page says what is stored.
- Back up games, statistics and settings to a file on the website, and restore
  them in another browser. Restoring combines statistics and never lowers them.
- A game open in two tabs stays the same in both, the solver remembers its step,
  and browsers are asked not to clear what is saved.
- Game settings on the website: mark mistakes at once, choose the digit before
  the cells, or hide the clock.
- The website is now at <https://rsdoku.vercel.app>, where it counts visits
  without cookies. Links shared from the terminal lead there. The old address
  still works, but games and statistics do not move between the two.
- Dark colors in the browser. They follow the system unless you choose.

## 0.3.0

- A fourth difficulty, expert, which takes a skyscraper, an XY-wing or a swordfish.
  Hints and the guide explain all three. Seeds give the same easy, normal and
  hard puzzles as before.
- Statistics in the terminal, with best times and a streak of daily puzzles.
  Press `b`. For a game begun in an earlier version, the time does not count as a
  best time, as there may have been hints.

## 0.2.0

- An English interface in the browser and the terminal. It follows the system
  language. To choose, use the button below the keys or `--lang`.
- A clock and statistics in the browser, with best times and a streak of daily
  puzzles.
- The daily puzzle, shared puzzles and a clock in the terminal. See `--daily` and
  `--link` in `rsdoku --help`.
- Notes can be filled in with all candidates at once. Filling in a digit removes
  the notes it rules out. Games from 0.1.0 can be continued, but 0.1.0
  cannot open those saved by this version.
- The web game works offline after the first visit, and can be installed.

## 0.1.0

The first release.

- Play in the browser or in the terminal, with progress saved after every move.
- Three difficulties, set by the techniques a puzzle takes. Every puzzle has one
  solution, and none needs guessing.
- Hints that name the technique, explain it step by step and mark it on the
  board.
- A guide to the rules and techniques, for those new to Sudoku.
- A daily puzzle and shareable links, in the browser.
