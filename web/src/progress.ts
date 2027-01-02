import { ACHIEVEMENTS, type Achievement } from "./achievements";
import { award } from "./awards";
import { badgeImage } from "./badge";
import { dayOf, nameDate, today } from "./daily";
import { element } from "./dom";
import { pick } from "./language";
import { NAMES, slug } from "./lesson-names";
import { LEVEL_ORDER, categoryOf, nameLevel } from "./levels";
import { lessonUrl, siteUrl } from "./links";
import { ENOUGH, type Mastery, masteries, nextToLearn } from "./mastery";
import { COMPARED, type GameRecord, compareTimes } from "./records";
import { type Category, currentStreak, formatTime } from "./stats";
import { learnedLessons, readEarned, readRecords, readStats } from "./storage";

const SVG = "http://www.w3.org/2000/svg";
/** How many games the chart has room for. */
const SHOWN = 30;
const LISTED = 5;

const dialog = element<HTMLDialogElement>("stats-dialog");
const tabs = element("stats-tabs");
const levelChoice = element<HTMLSelectElement>("trend-level");

let shownGames: GameRecord[] = [];

for (const tab of tabs.querySelectorAll<HTMLButtonElement>("button")) {
  tab.addEventListener("click", () => openTab(tab.value));
}
levelChoice.addEventListener("change", showTrend);
new ResizeObserver(() => dialog.open && !element("trend-chart").hidden && drawChart()).observe(element("trend-chart"));

export function openProgress() {
  award("");
  showOverview();
  showLevels();
  showSkills();
  showAchievements();
  dialog.showModal();
  openTab("overview");
}

function openTab(name: string) {
  for (const tab of tabs.querySelectorAll<HTMLButtonElement>("button")) {
    const isOpen = tab.value === name;
    tab.setAttribute("aria-pressed", String(isOpen));
    element(`stats-${tab.value}`).hidden = !isOpen;
  }
  // The chart needs to know how much room there is.
  if (name === "trend") showTrend();
}

function categoryNames(): [Category, string][] {
  return [
    ...(["classic", "mini", "diagonal"] as const).flatMap((kind) =>
      LEVEL_ORDER.map((level): [Category, string] => [categoryOf(level, kind), pick(...nameLevel(level, kind))]),
    ),
    ["daily", pick("每日一题", "Daily puzzle")],
  ];
}

function showOverview() {
  const stats = readStats();
  element("stats-rows").replaceChildren(
    ...categoryNames().flatMap(([category, name]) => {
      const { solved, best } = stats.tallies[category];
      // Those who do not play them need not see ten more rows.
      if (/^(mini|diagonal)-/.test(category) && solved === 0) return [];
      const row = document.createElement("tr");
      const heading = document.createElement("th");
      heading.scope = "row";
      heading.textContent = name;
      row.append(heading);
      for (const value of [String(solved), best === undefined ? "–" : formatTime(best)]) {
        row.insertCell().textContent = value;
      }
      return row;
    }),
  );
  const days = currentStreak(stats, today());
  element("streak").textContent = pick(
    `每日一题连续 ${days} 天，最长 ${stats.streak.longest} 天。`,
    `Daily puzzles in a row: ${days}. Longest: ${stats.streak.longest}.`,
  );
}

const timed = (category: string) =>
  readRecords().filter((record) => record.category === category && record.seconds !== undefined);

/** Offers the levels that were played, starting with the last one. */
function showLevels() {
  const records = readRecords().filter(({ seconds }) => seconds !== undefined);
  const played = new Set(records.map(({ category }) => category));
  levelChoice.replaceChildren(
    ...categoryNames()
      .filter(([category]) => played.has(category))
      .map(([category, name]) => new Option(name, category)),
  );
  levelChoice.value = records.at(-1)?.category ?? "";
}

function showTrend() {
  const games = timed(levelChoice.value);
  shownGames = games.slice(-SHOWN);
  const isEmpty = games.length === 0;
  element("trend-none").hidden = !isEmpty;
  element("trend").hidden = isEmpty;
  if (isEmpty) return;

  const times = compareTimes(games);
  const missing = 2 * COMPARED - games.filter(({ hinted }) => !hinted).length;
  element("trend-recent").textContent = times ? formatTime(times.recent) : "–";
  element("trend-change").textContent =
    times?.change === undefined
      ? pick(`再不用提示完成 ${missing} 局，就能看出快慢变化`, `${missing} more without hints to see how you are changing`)
      : times.change === 0
        ? pick(`和之前 ${COMPARED} 局一样`, `The same as the ${COMPARED} before`)
        : pick(
            `比之前 ${COMPARED} 局${times.change < 0 ? "快" : "慢"} ${formatTime(Math.abs(times.change))}`,
            `${formatTime(Math.abs(times.change))} ${times.change < 0 ? "faster" : "slower"} than the ${COMPARED} before`,
          );
  element("trend-legend").hidden = !shownGames.some(({ hinted }) => hinted);
  const chart = element("trend-chart");
  chart.hidden = shownGames.length < 2;
  if (!chart.hidden) drawChart();
  element("trend-games").replaceChildren(
    ...games
      .slice(-LISTED)
      .reverse()
      .map((game) => {
        const row = document.createElement("tr");
        const day = document.createElement("th");
        day.scope = "row";
        day.textContent = nameDate(dayOf(new Date(game.at)));
        row.append(day);
        row.insertCell().textContent = game.hinted ? pick("用过提示", "With hints") : game.best ? pick("新纪录", "New best") : "";
        row.insertCell().textContent = formatTime(game.seconds ?? 0);
        return row;
      }),
  );
}

function describeGame(game: GameRecord): string {
  const parts = [nameDate(dayOf(new Date(game.at))), formatTime(game.seconds ?? 0)];
  if (game.hinted) parts.push(pick("用过提示", "with hints"));
  if (game.best) parts.push(pick("新纪录", "new best"));
  return parts.join(pick("，", ", "));
}

/** Round times for the lines of the chart, up to at least the longest. */
function ticksFor(longest: number): number[] {
  const steps = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 36000, 86400];
  const step = steps.find((step) => step * 4 >= longest) ?? Math.ceil(longest / 4);
  const count = Math.max(1, Math.ceil(longest / step));
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

function drawChart() {
  const place = element("trend-chart");
  const width = place.clientWidth;
  if (width === 0) return;
  const height = 170;
  const games = shownGames;
  const ticks = ticksFor(Math.max(...games.map(({ seconds }) => seconds ?? 0)));
  const top = ticks.at(-1) || 1;
  const [left, right, above, below] = [48, 12, 12, 24];
  const x = (index: number) => left + ((width - left - right) * index) / (games.length - 1);
  const y = (seconds: number) => height - below - ((height - above - below) * seconds) / top;

  const svg = node("svg", { width, height, viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" });
  for (const tick of ticks) {
    svg.append(node("line", { class: "chart-line", x1: left, x2: width - right, y1: y(tick), y2: y(tick) }));
    svg.append(text(formatTime(tick), left - 8, y(tick) + 4, "end"));
  }
  const [first, last] = [games[0], games.at(-1)].map((game) => nameDate(dayOf(new Date(game?.at ?? 0))));
  svg.append(text(first ?? "", left, height - 6, "start"));
  if (last !== first) svg.append(text(last ?? "", width - right, height - 6, "end"));
  const guide = node("line", { class: "chart-guide", y1: above, y2: height - below, x1: 0, x2: 0 });
  svg.append(guide);
  svg.append(node("polyline", { class: "chart-times", points: games.map(({ seconds }, index) => `${x(index)},${y(seconds ?? 0)}`).join(" ") }));
  // Many of them would hide the line.
  const size = games.length > 15 ? 2.5 : 4;
  const radius = (game: GameRecord | undefined) => (game?.hinted ? Math.max(size, 3.5) : size);
  const dots = games.map((game, index) =>
    node("circle", {
      class: game.hinted ? "chart-dot hinted" : "chart-dot",
      cx: x(index),
      cy: y(game.seconds ?? 0),
      r: radius(game),
    }),
  );
  svg.append(...dots);
  place.replaceChildren(svg);

  const slider = element<HTMLInputElement>("trend-pick");
  slider.max = String(games.length - 1);
  const show = (index: number) => {
    const game = games[index];
    if (!game) return;
    slider.value = String(index);
    slider.setAttribute("aria-valuetext", describeGame(game));
    element("trend-game").textContent = describeGame(game);
    guide.setAttribute("x1", String(x(index)));
    guide.setAttribute("x2", String(x(index)));
    dots.forEach((dot, other) => dot.setAttribute("r", String(other === index ? 6 : radius(games[other]))));
  };
  const follow = ({ clientX }: PointerEvent) => {
    const share = (clientX - svg.getBoundingClientRect().left - left) / (width - left - right);
    show(Math.round(Math.min(1, Math.max(0, share)) * (games.length - 1)));
  };
  svg.addEventListener("pointermove", follow as EventListener);
  svg.addEventListener("pointerdown", follow as EventListener);
  slider.oninput = () => show(Number(slider.value));
  show(games.length - 1);
}

function node(name: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function text(content: string, x: number, y: number, anchor: string): SVGElement {
  const element = node("text", { x, y, "text-anchor": anchor });
  element.textContent = content;
  return element;
}

function describeMastery({ state, recent }: Mastery): string {
  const count = recent.length;
  switch (state) {
    case "unseen":
      return pick("还没用过", "Not used yet");
    case "told": {
      const told = recent.filter((alone) => !alone).length;
      return count === 1
        ? pick("上次看了讲解", "Explained last time")
        : pick(`最近 ${count} 局有 ${told} 局看了讲解`, `Explained in ${told} of the last ${count}`);
    }
    case "learning":
      return pick(`自己做到 ${count}/${ENOUGH} 局`, `Alone in ${count} of ${ENOUGH}`);
    case "known":
      return pick("学会了", "You know it");
  }
}

/** Shows which techniques the player can use alone, and what to learn next. */
function showSkills() {
  const all = masteries(readRecords());
  const next = nextToLearn(all);
  const link = element<HTMLAnchorElement>("skill-next");
  link.hidden = !next;
  if (next) {
    const [chinese, english] = NAMES[next.skill];
    const isNew = next.state === "unseen";
    link.href = lessonUrl(slug(next.skill));
    element("skill-next-title").textContent = isNew
      ? pick(`接着学：${chinese}`, `Learn next: ${english}`)
      : pick(`该练练：${chinese}`, `Worth practicing: ${english}`);
    element("skill-next-text").textContent = isNew
      ? pick("看看课程，再做几道练习。", "See the lesson and try a few exercises.")
      : pick("最近看过它的讲解。复习一下，再做几道练习。", "You had it explained lately. Go over it and try a few exercises.");
  }
  element("skill-states").replaceChildren(
    ...all.map((mastery) => {
      const item = document.createElement("li");
      item.className = mastery.state;
      const link = document.createElement("a");
      link.href = lessonUrl(slug(mastery.skill));
      link.textContent = pick(...NAMES[mastery.skill]);
      const words = document.createElement("span");
      words.textContent = describeMastery(mastery);
      item.append(link, words);
      return item;
    }),
  );
}

function showAchievements() {
  const earned = readEarned();
  const deeds = { stats: readStats(), records: readRecords(), lessons: learnedLessons() };
  element("achievement-count").textContent = pick(
    `已获得 ${Object.keys(earned).length}/${ACHIEVEMENTS.length}`,
    `${Object.keys(earned).length} of ${ACHIEVEMENTS.length} earned`,
  );
  // Those that can be shared first.
  const inOrder = [...ACHIEVEMENTS].sort((a, b) => Number(b.id in earned) - Number(a.id in earned));
  element("achievement-list").replaceChildren(
    ...inOrder.map((achievement) => {
      const { id, title, how, badge, target, progress } = achievement;
      const isEarned = id in earned;
      const item = document.createElement("li");
      item.classList.toggle("earned", isEarned);
      const words = document.createElement("div");
      const name = document.createElement("b");
      name.textContent = pick(...title);
      const detail = document.createElement("span");
      detail.textContent = pick(...how);
      words.append(name, detail);
      item.append(badgeImage(badge), words);
      if (isEarned) {
        const share = document.createElement("button");
        share.type = "button";
        share.textContent = pick("分享", "Share");
        share.setAttribute("aria-label", pick(`分享成就“${title[0]}”`, `Share the achievement “${title[1]}”`));
        share.addEventListener("click", () => void shareAchievement(achievement, earned[id] ?? ""));
        item.append(share);
      } else if (target > 1) {
        const count = document.createElement("span");
        count.className = "count";
        count.textContent = `${Math.min(progress(deeds), target)}/${target}`;
        item.append(count);
      }
      return item;
    }),
  );
}

async function shareAchievement(achievement: Achievement, day: string) {
  const [{ drawAchievement }, { openImage }] = await Promise.all([import("./card"), import("./share-image")]);
  const [chinese, english] = achievement.title;
  await openImage(
    await drawAchievement(achievement, day),
    `rsdoku-${achievement.id}`,
    pick(`我在 rsdoku 获得了成就“${chinese}”`, `I earned “${english}” on rsdoku`),
    siteUrl(""),
    pick("复制网站链接", "Copy link to the site"),
  );
}
