import { nameDate, today } from "./daily";
import { FIRST_DAY, addMonths, monthDays } from "./dates";
import { element } from "./dom";
import { pick } from "./language";
import { readStats, restore } from "./storage";

const dialog = element<HTMLDialogElement>("calendar-dialog");
const previous = element<HTMLButtonElement>("month-previous");
const next = element<HTMLButtonElement>("month-next");

/** The month on display, as YYYY-MM. */
let month = "";
/** The puzzle being played, if it is a daily one. */
let current: string | undefined;

export function startCalendar(onPick: (date: string) => void) {
  previous.addEventListener("click", () => turn(-1));
  next.addEventListener("click", () => turn(1));
  element("days").addEventListener("click", (event) => {
    const day = event.target instanceof Element && event.target.closest("button");
    if (!day) return;
    dialog.close();
    onPick(day.value);
  });
}

export function openCalendar(date?: string) {
  current = date;
  month = (date ?? today()).slice(0, 7);
  render();
  dialog.showModal();
  element("days").querySelector<HTMLElement>("[aria-current], .today")?.focus();
}

function turn(months: number) {
  month = addMonths(month, months);
  render();
}

function render() {
  const now = today();
  const [year, number] = month.split("-").map(Number);
  const names = "January February March April May June July August September October November December".split(" ");
  element("month").textContent = pick(`${year}年${number}月`, `${names[(number ?? 1) - 1]} ${year}`);
  previous.disabled = month <= FIRST_DAY.slice(0, 7);
  next.disabled = month >= now.slice(0, 7);
  previous.setAttribute("aria-label", pick("上个月", "Previous month"));
  next.setAttribute("aria-label", pick("下个月", "Next month"));

  const weekdays = pick("一二三四五六日", "SMTWTFS");
  element("weekdays").replaceChildren(
    ...[...weekdays].map((name) => {
      const cell = document.createElement("span");
      cell.textContent = name;
      return cell;
    }),
  );

  const solved = new Set(readStats().days);
  const begun = begunDays();
  const { blanks, days } = monthDays(month, pick(1, 0));
  const cells = days.map((date) => {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.value = date;
    cell.textContent = String(Number(date.slice(8)));
    cell.disabled = date > now || date < FIRST_DAY;
    const state = solved.has(date) ? "solved" : begun.has(date) ? "begun" : "";
    if (state) cell.classList.add(state);
    cell.classList.toggle("today", date === now);
    if (date === current) cell.setAttribute("aria-current", "date");
    const words = { solved: pick("，已完成", ", solved"), begun: pick("，没做完", ", not finished"), "": "" };
    cell.setAttribute(
      "aria-label",
      nameDate(date) + (date === now ? pick("，今天", ", today") : "") + words[state],
    );
    return cell;
  });
  // As many rows for every month, so that the buttons below stay put.
  const fillers = Array.from({ length: 42 - days.length }, () => document.createElement("span"));
  element("days").replaceChildren(...fillers.slice(0, blanks), ...cells, ...fillers.slice(blanks));

  const count = days.filter((date) => solved.has(date)).length;
  element("month-count").textContent = pick(
    `这个月完成了 ${count} 天`,
    `${count} ${count === 1 ? "day" : "days"} solved this month`,
  );
}

/** The days whose puzzles were left unfinished. */
function begunDays(): Set<string | undefined> {
  const sessions = [restore("daily"), restore("past")].filter((saved) => typeof saved === "object");
  const dates = sessions
    .filter(({ game }) => game.canUndo() && !game.isSolved())
    .map(({ date }) => date);
  for (const { game } of sessions) game.free();
  return new Set(dates);
}
