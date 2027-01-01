// Turns index.html into the pages of the site. The build and the development
// server use this, not the browser.
import { LESSONS, type Lesson } from "./curriculum.ts";
import type { Bilingual } from "./lesson-names.ts";
import type { Kind } from "./puzzle-text.ts";

/** Where search engines should send people, whichever copy of the site they
    come across. */
const SITE = "https://rsdoku.vercel.app/";

type Language = "zh" | "en";
const LANGUAGES: Language[] = ["zh", "en"];
const CODES = { zh: "zh-CN", en: "en" };

/** A page below the home page, in one language. */
interface Page {
  language: Language;
  /** Its address below that of the language, such as "learn/x-wing/". */
  name: string;
  /** Which link at the top leads to it. */
  section: "learn" | "solver" | "print" | "privacy";
  title: Bilingual;
  description: Bilingual;
  /** A class for the body. */
  kind?: string;
  render: (pick: Pick, link: (name: string) => string) => string;
}

type Pick = (text: Bilingual) => string;

const CONTENTS: Omit<Page, "language"> = {
  name: "learn/",
  section: "learn",
  title: ["学数独：从规则到高级技巧", "Learn Sudoku, from the rules to master techniques"],
  description: [
    `免费数独教程，共 ${LESSONS.length} 课，从规则讲到 X-Wing、剑鱼和 XY 链，配有图解和练习。`,
    `${LESSONS.length} free lessons, from the rules of Sudoku to X-wings, swordfish and XY-chains, with pictures and practice.`,
  ],
  kind: "at-contents",
  render: (pick, link) => renderArticle(undefined, pick, link),
};

const SOLVER: Omit<Page, "language"> = {
  name: "solver/",
  section: "solver",
  title: ["数独解题器：输入题目，一步步讲解", "Sudoku solver that explains every step"],
  description: [
    "免费在线数独求解。输入报纸或其他应用里的题目，看每一步用什么技巧、为什么这样填，也可以直接看答案。",
    "Free Sudoku solver. Type in a puzzle from a newspaper or an app and see which technique solves each step and why, or go straight to the answer.",
  ],
  render: renderSolver,
};

const PRINT: Omit<Page, "language"> = {
  name: "print/",
  section: "print",
  title: ["可打印的数独题，附答案", "Printable Sudoku puzzles with answers"],
  description: [
    "免费打印数独。选好难度、每页题数和页数，马上生成新题，答案单独成页，适合 A4 和 Letter 纸。",
    "Free Sudoku puzzles to print. Choose the level and how many go on a page, and get new ones with answers on a separate page, for A4 or Letter paper.",
  ],
  render: renderPrint,
};

const PRIVACY: Omit<Page, "language"> = {
  name: "privacy/",
  section: "privacy",
  title: ["隐私说明", "Privacy"],
  description: [
    "rsdoku 保存哪些数据、保存在哪里，以及怎样删除账号和云端数据。",
    "What rsdoku stores, where it is kept, and how to delete your account and everything saved for it.",
  ],
  render: renderPrivacy,
};

const PAGES: Page[] = LANGUAGES.flatMap((language) =>
  [CONTENTS, ...LESSONS.map(describeLesson), SOLVER, PRINT, PRIVACY].map((page) => ({ ...page, language })),
);

/** The address of a page, such as "en/learn/x-wing/". */
function pathOf({ language, name }: { language: Language; name: string }): string {
  return `${language}/${name}`;
}

const HOME_TITLE = "Sudoku 数独 | rsdoku";
const HOME_DESCRIPTION =
  "Play Sudoku free, with hints that explain their reasoning, a daily puzzle and lessons from the rules to master techniques. 免费在线数独，提示会讲清楚理由，还有每日一题和从规则到高级技巧的教程。";

/** For each script that a page loads after the first, the files it takes. The
    page asks for them at once, instead of finding out one by one. */
export type Preloads = Partial<Record<"play" | Page["section"], string[]>>;

/** All pages, as files to write next to index.html. */
export function buildPages(template: string, preloads?: Preloads): { file: string; html: string }[] {
  return [
    { file: "index.html", html: preload(renderHome(template), preloads?.play, "./") },
    { file: "404.html", html: renderMissing(template) },
    ...PAGES.map((page) => ({
      file: `${pathOf(page)}index.html`,
      html: preload(renderOther(template, page), preloads?.[page.section], rootOf(page)),
    })),
  ];
}

/** The page at an address of the development server. */
export function renderPage(template: string, url: string): string {
  const path = url.replace(/^\/|[?#].*$/g, "");
  const page = PAGES.find((page) => pathOf(page) === path);
  return page ? renderOther(template, page) : renderHome(template);
}

export function buildSitemap(): string {
  const urls = ["", ...PAGES.map(pathOf)].map((path) => `  <url><loc>${SITE}${path}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;
}

export function buildRobots(): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`;
}

/** The way from a page to the home page. */
function rootOf(page: Page): string {
  return "../".repeat(pathOf(page).split("/").length - 1);
}

function preload(html: string, files: string[] = [], root: string): string {
  const links = files.map((file) =>
    file.endsWith(".wasm")
      ? `<link rel="preload" as="fetch" type="application/wasm" crossorigin href="${root}${file}" />`
      : `<link rel="modulepreload" crossorigin href="${root}${file}" />`,
  );
  return html.replace("  </head>", () => [...links.map((link) => `    ${link}\n`), "  </head>"].join(""));
}

/** The page for addresses that lead nowhere. It can show up in any folder, so
    links start from the home page. */
function renderMissing(template: string): string {
  const text = ([chinese, english]: Bilingual) => `<span lang="zh">${chinese}</span><span lang="en">${english}</span>`;
  const link = (href: string, kind: string, words: Bilingual) => `<li><a href="${href}"${kind}>${text(words)}</a></li>`;
  const base = `<base href="/" />
    <script>
      // The copy on GitHub Pages is in a folder.
      if (location.hostname.endsWith(".github.io")) document.querySelector("base").href = "/rsdoku/";
    </script>`;
  return fill(template, "about", '<title>404 | rsdoku</title>\n    <meta name="robots" content="noindex" />')
    .replace('<meta charset="utf-8" />', (meta) => `${meta}\n    ${base}`)
    .replace(/ *<!-- play -->[^]*?<!-- \/play -->\n/g, "")
    .replace(/href="(#play|#daily)"/g, 'href="./$1"')
    .replace(/ *<!-- other -->\n/, () => `      <div id="missing" class="about">
        <h1>${text(["找不到这个页面", "Page not found"])}</h1>
        <p>${text(["网址可能打错了，或者页面已经移走。可以从这里继续：", "The address may be mistyped, or the page has moved. You can go on from here:"])}</p>
        <ul>
          ${link("./#play", "", ["玩数独", "Play Sudoku"])}
          ${link("./en/learn/", ' class="to-lessons"', ["学数独", "Learn Sudoku"])}
          ${link("./en/solver/", ' class="to-solver"', ["解题器", "Solve a puzzle"])}
          ${link("./en/print/", ' class="to-print"', ["打印数独", "Print puzzles"])}
        </ul>
      </div>
`);
}

function renderHome(template: string): string {
  const about = renderAbout(HOME_TITLE, HOME_DESCRIPTION, "");
  return fill(template, "about", about).replace(/ *<!-- (\/?play|other) -->\n/g, "");
}

function renderOther(template: string, page: Page): string {
  const { language, name } = page;
  const root = rootOf(page);
  const pick: Pick = ([chinese, english]) => escape(language === "zh" ? chinese : english);
  const other = pathOf({ language: language === "zh" ? "en" : "zh", name });
  const translations = LANGUAGES.map((language) => pathOf({ language, name })).map(
    (path, index) =>
      `<link rel="alternate" hreflang="${CODES[LANGUAGES[index]!]}" href="${SITE}${path}"${path === other ? ` data-translation="${other}"` : ""} />`,
  );
  const about = [
    renderAbout(`${pick(page.title)} | rsdoku`, pick(page.description), pathOf(page)),
    ...translations,
  ].join("\n    ");

  const link = (name: string) => (name.startsWith("#") ? root + name : `${root}${pathOf({ language, name })}`);
  const html = fill(template, "about", about)
    .replace(/ *<!-- play -->[^]*?<!-- \/play -->\n/g, "")
    .replace(/ *<!-- other -->\n/, () => page.render(pick, link))
    .replace("<body>", page.kind ? `<body class="${page.kind}">` : "<body>")
    .replace(`data-page="${page.section}"`, `data-page="${page.section}" aria-current="page"`)
    .replace(/href="\.\/en\//g, `href="./${language}/`)
    .replace(/href="(#play|#daily)"/g, 'href="./$1"')
    .replace(/((?:href|src)=")\.\//g, `$1${root}`);
  return html.replace(/<html lang="\w+"/, `<html lang="${CODES[language]}" data-root="${root}"`);
}

function describeLesson(lesson: Lesson): Omit<Page, "language"> {
  const [chinese, english] = lesson.title;
  const [chineseWords, englishWords] = lesson.list?.[0] ?? lesson.text[0]!;
  return {
    name: `learn/${lesson.id}/`,
    section: "learn",
    title: lesson.example
      ? [`${chinese}：数独技巧讲解和练习`, `${english}: Sudoku technique with practice`]
      : [`数独教程：${chinese}`, `Learn Sudoku: ${english}`],
    description: [shorten(chineseWords), shorten(englishWords)],
    render: (pick, link) => renderArticle(lesson, pick, link),
  };
}

/** Whole sentences, up to about what search engines show. */
function shorten(words: string): string {
  let text = "";
  for (const sentence of words.match(/[^。.]+[。.]\s?/g) ?? []) {
    if (text && text.length + sentence.length > 200) break;
    text += sentence;
  }
  return text.trim();
}

function renderAbout(title: string, description: string, path: string): string {
  return `<title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${SITE}${path}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="rsdoku" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${SITE}${path}" />
    <meta property="og:image" content="${SITE}preview.png" />
    <meta name="twitter:card" content="summary_large_image" />`;
}

/** A lesson beside the list of them. Without one, it is the page of the list. */
function renderArticle(lesson: Lesson | undefined, pick: Pick, link: (name: string) => string): string {
  const linkTo = ({ id }: Lesson) => link(`learn/${id}/`);
  const groups = [...new Set(LESSONS.map(({ group }) => group))].map((group) => {
    const items = LESSONS.filter((entry) => entry.group === group).map(
      (entry) =>
        `<li><a href="${linkTo(entry)}" data-lesson="${entry.id}"${entry === lesson ? ' aria-current="page"' : ""}>${pick(entry.title)}</a></li>`,
    );
    return `<h2>${pick(group)}</h2>\n            <ul>${items.join("")}</ul>`;
  });

  // The list starts with the first lesson beside it, where there is room.
  const index = lesson ? LESSONS.indexOf(lesson) : 0;
  const { id, title, level, list, text } = LESSONS[index]!;
  const words = [
    level && `<p class="lesson-level">${pick(level)}</p>`,
    list && `<ol>${list.map((item) => `<li>${pick(item)}</li>`).join("")}</ol>`,
    ...text.map((paragraph) => `<p>${pick(paragraph)}</p>`),
  ].filter(Boolean);
  const previous = LESSONS[index - 1];
  const next = LESSONS[index + 1];
  const steps = [
    previous && `<a href="${linkTo(previous)}">${pick(["上一课：", "Previous: "])}${pick(previous.title)}</a>`,
    next
      ? `<a class="onward" href="${linkTo(next)}">${pick(["下一课：", "Next: "])}${pick(next.title)}</a>`
      : `<a class="onward" href="${link("#play")}">${pick(["去下一局试试", "Try it in a game"])}</a>`,
  ].filter(Boolean);
  const heading = lesson ? "h1" : "h2";

  return `      <div id="learn-page">
        <nav id="contents">
          <${lesson ? "p" : "h1"} class="contents-title">${pick(["学数独", "Learn Sudoku"])}</${lesson ? "p" : "h1"}>
          <p id="progress">${pick([`共 ${LESSONS.length} 课`, `${LESSONS.length} lessons`])}</p>
          <div id="lesson-list">
            ${groups.join("\n            ")}
          </div>
        </nav>
        <article id="lesson" data-lesson="${id}">
          <a class="back" href="${link("learn/")}">${pick(["全部课程", "All lessons"])}</a>
          <${heading} class="lesson-title">${pick(title)}</${heading}>
          <div class="words">
            ${words.join("\n            ")}
          </div>
          ${list ? "" : '<div class="boards"></div>'}
          ${lesson?.game ? `<a class="button whole-game" href="${link(lesson.game.link)}">${pick(lesson.game.label)}</a>` : ""}
          <nav class="steps">${steps.join("")}</nav>
        </article>
      </div>
`;
}

function renderSolver(pick: Pick, link: (name: string) => string): string {
  const button = (id: string, text: Bilingual, kind = "") =>
    `<button id="${id}" type="button"${kind}>${pick(text)}</button>`;
  const kinds = renderKinds(pick);
  const techniques = LESSONS.filter(({ example }) => example).map(
    ({ id, title }) => `<li><a href="${link(`learn/${id}/`)}">${pick(title)}</a></li>`,
  );
  return `      <div class="play-page">
        <div class="play-head">
          <h1>${pick(["数独解题器", "Sudoku solver"])}</h1>
          <p class="quiet">${pick(["输入题目，一步步讲怎么解", "Type in a puzzle, see each step"])}</p>
        </div>
        <div id="board" class="grid" role="grid"></div>
        <div class="controls">
          <div class="info"><p id="left"></p><p id="level"></p></div>
          <div id="typing">
            <div id="keypad" role="group"></div>
            <div class="more">
              ${button("skip", ["空格", "Empty cell"])}
              ${button("erase", ["退格", "Erase"])}
              ${button("clear", ["清空", "Clear"])}
            </div>
            <div class="choices"><label>${pick(["玩法", "Kind of puzzle"])} ${kinds}</label></div>
            <p id="status" role="status"></p>
            <div class="more">
              ${button("solve", ["开始讲解", "Explain the steps"], ' class="primary"')}
              ${button("example", ["试试例题", "Try an example"])}
            </div>
            <p class="keys">${pick(["键盘：1–9 填数，空格键跳过，退格擦除，方向键移动。也可以直接粘贴题目，一格一个字符", "Keyboard: 1–9 fill in, Space skips, Backspace erases, arrows move. You can also paste a puzzle, with one character for each cell"])}</p>
          </div>
          <div id="solving" hidden>
            <section id="hint-panel" aria-labelledby="hint-name">
              <h2><span id="hint-name"></span> <span id="hint-count"></span></h2>
              <p id="hint-text" aria-live="polite"></p>
              <div class="hint-actions">
                ${button("hint-back", ["上一步", "Back"])}
                <button id="hint-next" type="button" class="primary"></button>
              </div>
              <a id="hint-learn" href="${link("learn/")}">${pick(["学学这个技巧", "Learn this technique"])}</a>
            </section>
            <div class="more">
              <button id="answer" type="button"></button>
              ${button("edit", ["修改题目", "Edit puzzle"])}
              <a id="play" class="button" href="${link("#play")}">${pick(["自己做", "Play it"])}</a>
            </div>
          </div>
        </div>
      </div>
      <section class="about">
        <h2>${pick(["怎么用", "How to use it"])}</h2>
        <ol>
          <li>${pick(["从左上角开始，一行一行输入题目。填好一格会自动跳到下一格，空着的点“空格”。", "Start at the top left and type in the puzzle row by row. Each digit moves on to the next cell. Skip the empty ones."])}</li>
          <li>${pick(["点“开始讲解”。如果有数字输错或漏掉，这里会告诉你。", "Choose “Explain the steps”. If a digit is wrong or missing, you will be told."])}</li>
          <li>${pick(["跟着一步步看，每一步都会说出技巧和理由，并在棋盘上标出来。赶时间就直接看答案。", "Follow the steps. Each one names the technique, gives the reason and marks it on the board. In a hurry, go straight to the answer."])}</li>
        </ol>
        <h2>${pick(["能讲解哪些技巧", "Techniques it explains"])}</h2>
        <p>${pick(["总是先用最简单的办法。遇到更难的题，它也能给出答案，只是有些步骤讲不了。", "It always uses the easiest one that works. For harder puzzles it still finds the answer, but cannot explain every step."])}</p>
        <ul>${techniques.join("")}</ul>
      </section>
`;
}

/** A choice between the ways to play. */
function renderKinds(pick: Pick): string {
  const kinds: [Kind, Bilingual][] = [
    ["classic", ["普通 9×9", "Classic 9×9"]],
    ["mini", ["迷你 6×6", "Mini 6×6"]],
    ["diagonal", ["对角线", "Diagonal"]],
  ];
  return `<select id="kind">${kinds.map(([kind, name]) => `<option value="${kind}">${pick(name)}</option>`).join("")}</select>`;
}

function renderPrint(pick: Pick, link: (name: string) => string): string {
  const levels: Bilingual[] = [["简单", "Easy"], ["普通", "Normal"], ["困难", "Hard"], ["专家", "Expert"], ["大师", "Master"]];
  const options = (values: number[], chosen: number) =>
    values.map((value) => `<option${value === chosen ? " selected" : ""}>${value}</option>`).join("");
  return `      <div id="print-page">
        <div class="print-setup">
          <h1>${pick(["打印数独", "Print Sudoku puzzles"])}</h1>
          <div id="levels" role="group">
            ${levels.map((level, value) => `<button type="button" value="${value}" aria-pressed="${value === 1}">${pick(level)}</button>`).join("\n            ")}
          </div>
          <div class="choices">
            <label>${pick(["每页题数", "Puzzles on a page"])} <select id="per-page">${options([1, 2, 4, 6], 4)}</select></label>
            <label>${pick(["页数", "Pages of puzzles"])} <select id="page-count">${options([1, 2, 3, 4, 5], 1)}</select></label>
            <label>${pick(["玩法", "Kind of puzzle"])} ${renderKinds(pick)}</label>
            <label><input id="with-answers" type="checkbox" checked /> ${pick(["附上答案", "Add the answers"])}</label>
          </div>
          <div class="more">
            <button id="print" type="button" class="primary">${pick(["打印", "Print"])}</button>
            <button id="renew" type="button">${pick(["换一批题", "New puzzles"])}</button>
          </div>
          <p id="status" role="status"></p>
        </div>
        <div id="sheets"><div class="sheet"></div><div class="sheet"></div></div>
        <section class="about">
          <h2>${pick(["小提示", "Good to know"])}</h2>
          <ul>
            <li>${pick(["每次打开都是新题，每道题只有一个解，靠推理就能做完。", "The puzzles are new each time. Each has one solution, which logic alone can reach."])}</li>
            <li>${pick(["想存成 PDF，在打印窗口里选“存储为 PDF”。", "To keep them as a PDF, choose “Save as PDF” when printing."])}</li>
            <li>${pick(["答案在最后，单独成页，发题时可以先收起来。", "The answers come last, on pages of their own, so you can keep them back."])}</li>
            <li>${pick(["做题卡住了？", "Stuck on one?"])} <a href="${link("solver/")}">${pick(["把题目输入解题器，看每一步怎么解", "Type it into the solver to see each step"])}</a></li>
          </ul>
        </section>
      </div>
`;
}

function renderPrivacy(pick: Pick): string {
  const section = (title: Bilingual, items: Bilingual[]) =>
    `<h2>${pick(title)}</h2>\n        <ul>${items.map((item) => `<li>${pick(item)}</li>`).join("")}</ul>`;
  return `      <div id="privacy" class="about">
        <h1>${pick(["隐私说明", "Privacy"])}</h1>
        <p>${pick(["rsdoku 是个人开源项目，没有广告，也不出售数据。最后更新：2026 年 12 月 31 日。", "rsdoku is a personal open-source project. It shows no ads and sells no data. Last updated on December 31, 2026."])}</p>
        ${section(["不登录时", "Without an account"], [
          ["题目进度、战绩、成就、学过的课程和设置，只保存在你的浏览器里，不会上传。", "Your games, statistics, achievements, lessons and settings are only kept in your browser. They are not uploaded."],
          ["清除浏览器数据会把它们一起删掉。可以在“战绩”里备份到文件。", "Clearing the data of your browser deletes them. You can back them up to a file from the statistics."],
        ])}
        ${section(["登录后", "With an account"], [
          ["登录由 GitHub 或 Google 完成，我们看不到你的密码。", "You sign in with GitHub or Google. We never see your password."],
          ["它们会把你的邮箱、名字、头像地址和账号编号交给我们，只用来认出你是谁，并在账号窗口里显示名字。我们不会给你发邮件。", "They pass on your email address, name, the address of your picture and your account number. We only use them to recognize you and to show your name in the account window. We do not send you email."],
          ["上面列出的进度、战绩、成就、课程和设置会同步到云端，只有你自己的账号能读取和修改。网站的维护者管理数据库，技术上能看到，但只会在排查故障时查看。", "The games, statistics, achievements, lessons and settings listed above are synced to the cloud. Only your own account can read or change them. The maintainer of the site runs the database and could see them, but only looks when something has to be fixed."],
          ["登录状态保存在你的浏览器里，退出登录后删除。", "Your browser remembers that you are signed in until you sign out."],
        ])}
        ${section(["谁在帮忙处理数据", "Who processes data for us"], [
          ["账号和云端数据存放在 Supabase。它会短期保留含有 IP 地址的访问日志。", "Accounts and saved data are kept at Supabase, which also keeps access logs with IP addresses for a short time."],
          ["网站放在 Vercel，用它统计访问量，不用 Cookie，也不记录你在玩哪道题。", "The site is hosted by Vercel, which counts visits without cookies and without the puzzle you play."],
        ])}
        ${section(["删除数据", "Deleting your data"], [
          ["登录后打开“账号与同步”，点“删除账号和云端数据”，会立即删除，无法恢复。浏览器里的记录会留下，可以在浏览器设置里清除。", "Sign in, open “Account and sync” and choose “Delete account and cloud data”. They are deleted at once and cannot be recovered. The records in your browser stay until you clear them in its settings."],
          ["也可以在 GitHub 或 Google 的账号设置里，撤销对 rsdoku 的授权。", "You can also take back the access of rsdoku in the settings of your GitHub or Google account."],
        ])}
        <h2>${pick(["联系", "Contact"])}</h2>
        <p>${pick(["有问题可以", "Questions are welcome"])} <a href="https://github.com/honkinglin/rsdoku/issues">${pick(["在 GitHub 上提出", "on GitHub"])}</a>${pick(["，那里的内容是公开的，请不要写个人信息。", ". What you write there is public, so please leave out personal details."])}</p>
      </div>
`;
}

/** Replaces what is between two comments. */
function fill(template: string, name: string, content: string): string {
  const place = new RegExp(`<!-- ${name} -->[^]*?<!-- /${name} -->`);
  if (!place.test(template)) throw new Error(`no place for ${name} in index.html`);
  return template.replace(place, () => content);
}

function escape(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}
