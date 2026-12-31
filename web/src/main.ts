import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "./style.css";
import { award } from "./awards";
import { isSignedIn, canSignIn, takeReturn } from "./cloud";
import { element } from "./dom";
import { pick, switchLanguage } from "./language";
import { siteUrl } from "./links";
import { isDark, startTheme, switchTheme } from "./theme";
import { countVisits } from "./visits";

/** Names the buttons at the top, which only show icons. */
function nameButtons() {
  const labels: [id: string, label: string][] = [
    ["account", pick("账号与同步", "Account and sync")],
    ["stats", pick("战绩和成就", "Statistics and achievements")],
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
  if (document.querySelector("#privacy")) return { applyLanguage() {}, async start() {} };
  if (document.querySelector("#missing")) return import("./missing");
  return import("./play");
}

/** Accounts take a while to load, and most players do without. */
function startAccount() {
  if (!canSignIn()) return;
  const returned = takeReturn();
  document.documentElement.toggleAttribute("data-member", isSignedIn());
  let started: Promise<typeof import("./account")> | undefined;
  const load = () =>
    (started ??= import("./account").then(async (account) => {
      await account.start(returned);
      return account;
    }));
  for (const id of ["account", "open-account"]) {
    element(id).addEventListener("click", async () => {
      element<HTMLDialogElement>("stats-dialog").close();
      await (await load()).openAccount();
    });
  }
  return returned || isSignedIn() ? load : undefined;
}

async function main() {
  const loadAccount = startAccount();
  startTheme(nameButtons);
  // For what was done before there were achievements, so without a fuss.
  award("");
  nameButtons();
  element("stats").addEventListener("click", async () => {
    (await import("./progress")).openProgress();
  });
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
  // Playing goes on without it.
  loadAccount?.().catch(console.warn);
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
