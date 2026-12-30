// Turns index.html into the pages of the site. The build and the development
// server use this, not the browser.
import { LESSONS, type Lesson } from "./curriculum.ts";
import type { Bilingual } from "./lesson-names.ts";

/** Where search engines should send people, whichever copy of the site they
    come across. */
const SITE = "https://rsdoku.vercel.app/";

type Language = "zh" | "en";
const LANGUAGES: Language[] = ["zh", "en"];
const CODES = { zh: "zh-CN", en: "en" };

/** A page below the home page. Without a lesson, it is the list of them. */
interface LessonPage {
  language: Language;
  lesson?: Lesson;
}

const LESSON_PAGES: LessonPage[] = LANGUAGES.flatMap((language) => [
  { language },
  ...LESSONS.map((lesson) => ({ language, lesson })),
]);

/** The address of a page below the home page, such as "en/learn/x-wing/". */
function pathOf({ language, lesson }: LessonPage): string {
  return `${language}/learn/${lesson ? `${lesson.id}/` : ""}`;
}

const HOME_TITLE = "Sudoku 数独 | rsdoku";
const HOME_DESCRIPTION =
  "Play Sudoku free, with hints that explain their reasoning, a daily puzzle and lessons from the rules to expert techniques. 免费在线数独，提示会讲清楚理由，还有每日一题和从规则到高级技巧的教程。";

/** All pages, as files to write next to index.html. */
export function buildPages(template: string): { file: string; html: string }[] {
  return [
    { file: "index.html", html: renderHome(template) },
    ...LESSON_PAGES.map((page) => ({
      file: `${pathOf(page)}index.html`,
      html: renderLesson(template, page),
    })),
  ];
}

/** The page at an address of the development server. */
export function renderPage(template: string, url: string): string {
  const path = url.replace(/^\/|[?#].*$/g, "");
  const page = LESSON_PAGES.find((page) => pathOf(page) === path);
  return page ? renderLesson(template, page) : renderHome(template);
}

export function buildSitemap(): string {
  const urls = ["", ...LESSON_PAGES.map(pathOf)].map((path) => `  <url><loc>${SITE}${path}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;
}

export function buildRobots(): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`;
}

function renderHome(template: string): string {
  const about = renderAbout(HOME_TITLE, HOME_DESCRIPTION, "");
  return fill(template, "about", about).replace(/ *<!-- (\/?play|learn) -->\n/g, "");
}

function renderLesson(template: string, page: LessonPage): string {
  const { language, lesson } = page;
  const root = "../".repeat(pathOf(page).split("/").length - 1);
  const pick = ([chinese, english]: Bilingual) => escape(language === "zh" ? chinese : english);
  const other = { language: language === "zh" ? "en" : "zh", lesson } as LessonPage;
  const translations = LANGUAGES.map((language) => ({ language, lesson })).map(
    (page) =>
      `<link rel="alternate" hreflang="${CODES[page.language]}" href="${SITE}${pathOf(page)}"${page.language === other.language ? ` data-translation="${pathOf(other)}"` : ""} />`,
  );
  const about = [
    renderAbout(titleOf(lesson, pick), describe(lesson, pick), pathOf(page)),
    ...translations,
  ].join("\n    ");

  const html = fill(template, "about", about)
    .replace(/ *<!-- play -->[^]*?<!-- \/play -->\n/g, "")
    .replace(/ *<!-- learn -->\n/, () => renderArticle(page, pick, root))
    .replace("<body>", lesson ? "<body>" : '<body class="at-contents">')
    .replace('data-page="learn"', 'data-page="learn" aria-current="page"')
    .replace(/href="\.\/en\/learn\/"/g, `href="./${language}/learn/"`)
    .replace(/href="(#play|#daily)"/g, 'href="./$1"')
    .replace(/((?:href|src)=")\.\//g, `$1${root}`);
  return html.replace(/<html lang="\w+"/, `<html lang="${CODES[language]}" data-root="${root}"`);
}

type Pick = (text: Bilingual) => string;

function titleOf(lesson: Lesson | undefined, pick: Pick): string {
  if (!lesson) {
    return pick(["学数独：从规则到高级技巧 | rsdoku", "Learn Sudoku, from the rules to expert techniques | rsdoku"]);
  }
  const [chinese, english] = lesson.title;
  return pick(
    lesson.example
      ? [`${chinese}：数独技巧讲解和练习 | rsdoku`, `${english}: Sudoku technique with practice | rsdoku`]
      : [`数独教程：${chinese} | rsdoku`, `Learn Sudoku: ${english} | rsdoku`],
  );
}

function describe(lesson: Lesson | undefined, pick: Pick): string {
  if (!lesson) {
    return pick([
      `免费数独教程，共 ${LESSONS.length} 课，从规则讲到 X-Wing 和剑鱼，配有图解和练习。`,
      `${LESSONS.length} free lessons, from the rules of Sudoku to X-wings and swordfish, with pictures and practice.`,
    ]);
  }
  // Whole sentences, up to about what search engines show.
  const sentences = pick(lesson.list?.[0] ?? lesson.text[0]!).match(/[^。.]+[。.]\s?/g) ?? [];
  let text = "";
  for (const sentence of sentences) {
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

function renderArticle({ language, lesson }: LessonPage, pick: Pick, root: string): string {
  const link = (lesson: Lesson) => `${root}${pathOf({ language, lesson })}`;
  const groups = [...new Set(LESSONS.map(({ group }) => group))].map((group) => {
    const items = LESSONS.filter((entry) => entry.group === group).map(
      (entry) =>
        `<li><a href="${link(entry)}" data-lesson="${entry.id}"${entry === lesson ? ' aria-current="page"' : ""}>${pick(entry.title)}</a></li>`,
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
    previous && `<a href="${link(previous)}">${pick(["上一课：", "Previous: "])}${pick(previous.title)}</a>`,
    next
      ? `<a class="onward" href="${link(next)}">${pick(["下一课：", "Next: "])}${pick(next.title)}</a>`
      : `<a class="onward" href="${root}#play">${pick(["去下一局试试", "Try it in a game"])}</a>`,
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
          <a class="back" href="${root}${pathOf({ language })}">${pick(["全部课程", "All lessons"])}</a>
          <${heading} class="lesson-title">${pick(title)}</${heading}>
          <div class="words">
            ${words.join("\n            ")}
          </div>
          ${list ? "" : '<div class="boards"></div>'}
          <nav class="steps">${steps.join("")}</nav>
        </article>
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
