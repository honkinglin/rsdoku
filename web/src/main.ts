import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "./style.css";
import { today } from "./daily";
import { element } from "./dom";
import { pick, switchLanguage } from "./language";
import { CATEGORIES, LEVELS, LEVEL_ORDER } from "./levels";
import { siteUrl } from "./links";
import { type Category, currentStreak, formatTime } from "./stats";
import { readStats } from "./storage";
import { isDark, startTheme, switchTheme } from "./theme";
import { countVisits } from "./visits";

const statsDialog = element<HTMLDialogElement>("stats-dialog");

function showStats() {
  const stats = readStats();
  const { tallies, streak } = stats;
  const rows: [name: string, category: Category][] = [
    ...LEVEL_ORDER.map((level): [string, Category] => [pick(...LEVELS[level]), CATEGORIES[level]]),
    [pick("每日一题", "Daily puzzle"), "daily"],
  ];
  element("stats-rows").replaceChildren(
    ...rows.map(([name, category]) => {
      const { solved, best } = tallies[category];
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
    `每日一题连续 ${days} 天，最长 ${streak.longest} 天。`,
    `Daily puzzles in a row: ${days}. Longest: ${streak.longest}.`,
  );
  statsDialog.showModal();
}

/** Names the buttons at the top, which only show icons. */
function nameButtons() {
  const labels: [id: string, label: string][] = [
    ["stats", pick("战绩", "Statistics")],
    ["language", pick("Switch to English", "切换到中文")],
    ["theme", isDark() ? pick("切换到浅色", "Use light colors") : pick("切换到深色", "Use dark colors")],
    ["github", pick("GitHub 仓库", "Source code on GitHub")],
  ];
  for (const [id, label] of labels) {
    element(id).setAttribute("aria-label", label);
    element(id).title = label;
  }
}

function openPage() {
  if (document.querySelector("#lesson")) return import("./learn");
  if (document.querySelector("#solving")) return import("./solver");
  if (document.querySelector("#sheets")) return import("./print");
  if (document.querySelector("#missing")) return import("./missing");
  return import("./play");
}

async function main() {
  startTheme(nameButtons);
  nameButtons();
  element("stats").addEventListener("click", showStats);
  element("save-backup").addEventListener("click", async () => {
    await (await import("./backup")).saveBackup();
  });
  const file = element<HTMLInputElement>("backup-file");
  element("open-backup").addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const [chosen] = file.files ?? [];
    // So that choosing the same file again counts as a change.
    file.value = "";
    if (chosen) await (await import("./backup")).openBackup(chosen);
  });
  element("theme").addEventListener("click", () => {
    switchTheme();
    nameButtons();
  });

  // The other pages exist once for each language, while the game is one page.
  const translation = document.querySelector<HTMLLinkElement>("link[data-translation]");
  const page = await openPage();
  element("language").addEventListener("click", () => {
    switchLanguage();
    if (translation) {
      location.href = siteUrl(translation.dataset.translation ?? "");
      return;
    }
    nameButtons();
    page.applyLanguage();
  });
  page.applyLanguage();
  await page.start();

  countVisits();
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    // Without it, the game still works while there is a network.
    navigator.serviceWorker.register(siteUrl("sw.js")).catch(console.warn);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  const place = document.querySelector("#status, .boards");
  if (place) place.textContent = pick(
    "页面没能加载，请刷新；如果还不行，请更新浏览器",
    "The page could not load. Reload it, or update your browser if that does not help.",
  );
});
