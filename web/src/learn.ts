import { LESSONS, type Lesson } from "./lessons";
import { pick } from "./language";
import { learnedLessons, storeLearned } from "./storage";

const contents = document.querySelector<HTMLElement>("#lesson-list")!;
const progress = document.querySelector<HTMLElement>("#progress")!;
const article = document.querySelector<HTMLElement>("#lesson")!;

let current: Lesson | undefined;

/** Shows a lesson. Without one, narrow screens show the contents and wide ones
    also the first lesson. */
export function showLesson(id: string | undefined) {
  const index = Math.max(0, LESSONS.findIndex((lesson) => lesson.id === id));
  const lesson = LESSONS[index]!;
  document.body.classList.toggle("at-contents", lesson.id !== id);
  current = lesson;

  const back = link("#learn", pick("全部课程", "All lessons"));
  back.className = "back";
  const title = document.createElement("h1");
  title.textContent = lesson.title();
  const words = document.createElement("div");
  words.className = "words";
  const boards = document.createElement("div");
  boards.className = "boards";
  const finished = () => {
    storeLearned(lesson.id);
    renderContents();
  };
  // Not from the contents, where the lesson may not even be visible.
  lesson.fill(words, boards, finished);

  const steps = document.createElement("nav");
  steps.className = "steps";
  const previous = LESSONS[index - 1];
  const next = LESSONS[index + 1];
  if (previous) steps.append(link(`#learn/${previous.id}`, pick("上一课：", "Previous: ") + previous.title()));
  const onward = next
    ? link(`#learn/${next.id}`, pick("下一课：", "Next: ") + next.title())
    : link("#play", pick("去下一局试试", "Try it in a game"));
  onward.className = "onward";
  steps.append(onward);
  article.replaceChildren(back, title, words, ...(boards.childElementCount ? [boards] : []), steps);
  renderContents();
}

function link(href: string, text: string): HTMLAnchorElement {
  const element = document.createElement("a");
  element.href = href;
  element.textContent = text;
  return element;
}

function renderContents() {
  const learned = learnedLessons();
  const done = LESSONS.filter(({ id }) => learned.has(id)).length;
  progress.textContent = pick(
    `共 ${LESSONS.length} 课，已完成 ${done} 课`,
    `${done} of ${LESSONS.length} lessons done`,
  );
  const groups = new Map<string, HTMLElement>();
  for (const lesson of LESSONS) {
    const name = pick(...lesson.group);
    let list = groups.get(name);
    if (!list) {
      list = document.createElement("ul");
      groups.set(name, list);
    }
    const item = document.createElement("li");
    const entry = link(`#learn/${lesson.id}`, lesson.title());
    if (lesson === current) entry.setAttribute("aria-current", "page");
    if (learned.has(lesson.id)) {
      entry.className = "learned";
      const note = document.createElement("span");
      note.className = "hidden-text";
      note.textContent = pick("（已完成）", " (done)");
      entry.append(note);
    }
    item.append(entry);
    list.append(item);
  }
  contents.replaceChildren(
    ...[...groups].flatMap(([name, list]) => {
      const heading = document.createElement("h2");
      heading.textContent = name;
      return [heading, list];
    }),
  );
}
