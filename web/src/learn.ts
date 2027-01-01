import init from "../wasm/rsdoku_wasm.js";
import { award } from "./awards";
import { kindBoards, rulesBoards, techniqueBoards } from "./boards";
import { LESSONS } from "./curriculum";
import { element } from "./dom";
import { pick } from "./language";
import { announce } from "./toast";
import { learnedLessons, storeLearned } from "./storage";

/** The page itself is there from the start, see pages.ts. Only the boards and
    what the reader has done are left to add. */
export async function start() {
  const id = element("lesson").dataset.lesson;
  const lesson = LESSONS.find((lesson) => lesson.id === id);
  if (!lesson) throw new Error(`no lesson ${id}`);
  const onDone = () => {
    storeLearned(lesson.id);
    showProgress();
    announce(award());
  };
  showProgress();
  window.addEventListener("storage", showProgress);
  // There is nothing to practice in this one.
  if (lesson.list) {
    onDone();
    return;
  }
  await init();
  const boards = lesson.example
    ? techniqueBoards(lesson.example, onDone)
    : lesson.id === "mini" || lesson.id === "diagonal"
      ? kindBoards(lesson.id, onDone)
      : rulesBoards(onDone);
  document.querySelector(".boards")?.replaceChildren(...boards);
}

/** The page is in one language only. */
export function applyLanguage() {}

function showProgress() {
  const learned = learnedLessons();
  const done = LESSONS.filter(({ id }) => learned.has(id)).length;
  element("progress").textContent = pick(
    `共 ${LESSONS.length} 课，已完成 ${done} 课`,
    `${done} of ${LESSONS.length} lessons done`,
  );
  for (const link of document.querySelectorAll<HTMLElement>("#lesson-list a")) {
    if (!learned.has(link.dataset.lesson ?? "") || link.classList.contains("learned")) continue;
    link.classList.add("learned");
    const note = document.createElement("span");
    note.className = "hidden-text";
    note.textContent = pick("（已完成）", " (done)");
    link.append(note);
  }
}
