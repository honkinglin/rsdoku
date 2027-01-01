import { AuthClient } from "@supabase/auth-js";
import { ask } from "./ask";
import { AUTH_KEY, CLOUD, CLOUD_KEY, type Returned } from "./cloud";
import { nameDate } from "./daily";
import { element } from "./dom";
import { kindOf } from "./kinds";
import { pick } from "./language";
import { nameLevel } from "./levels";
import {
  type Conflict,
  type Player,
  type Status,
  deleteAccount,
  forgetPlayer,
  lastPlayer,
  resolve,
  startSync,
  sync,
} from "./sync";
import { GAME_KEYS, LEARNED_KEY } from "./storage";
import { tell } from "./toast";

const dialog = element<HTMLDialogElement>("account-dialog");
const statusText = element("account-status");
const again = element<HTMLButtonElement>("account-sync");

const auth = new AuthClient({
  url: `${CLOUD}/auth/v1`,
  headers: { apikey: CLOUD_KEY },
  storageKey: AUTH_KEY,
  flowType: "pkce",
  // See takeReturn.
  detectSessionInUrl: false,
});

let status: Status = "idle";
/** Conflicts are asked about once, not each time. */
const asked = new Set<string>();

const currentUser = async () => (await auth.getSession()).data.session?.user ?? null;

async function currentPlayer(): Promise<Player | null> {
  const { data } = await auth.getSession();
  return data.session && { id: data.session.user.id, token: data.session.access_token };
}

/** Starts with a player who is signed in or has just come back from doing so,
    or for one who wants to. */
export async function start(returned?: Returned | null) {
  startSync({ player: currentPlayer, onConflict: (conflicts) => void settle(conflicts), onStatus: show, onGone: leave });
  for (const button of dialog.querySelectorAll<HTMLButtonElement>("button[data-provider]")) {
    button.addEventListener("click", () => void signIn(button.dataset.provider as "github" | "google"));
  }
  again.addEventListener("click", () => void sync());
  element("sign-out").addEventListener("click", () => void signOut());
  element("delete-account").addEventListener("click", () => void removeAccount());
  auth.onAuthStateChange((event) => {
    // Also when it happened in another tab, or the account is gone.
    if (event === "SIGNED_OUT") mark(false);
  });

  if (returned) await finishSignIn(returned);
  else if (await currentUser()) await welcome();
  else mark(false);
}

export async function openAccount() {
  await showUser();
  if (!dialog.open) dialog.showModal();
}

/** Tells the rest of the page whether someone is signed in. */
function mark(isIn: boolean) {
  document.documentElement.toggleAttribute("data-member", isIn);
}

async function showUser() {
  const user = await currentUser();
  mark(user !== null);
  const { full_name: fullName, name, user_name: userName } = user?.user_metadata ?? {};
  element("account-name").textContent = [fullName, name, userName, user?.email].find(Boolean) ?? "";
  show(status);
}

function show(next: Status) {
  status = next;
  const now = new Date().toTimeString().slice(0, 5);
  statusText.textContent = {
    idle: "",
    syncing: pick("正在同步…", "Syncing…"),
    synced: pick(`已同步（${now}）`, `Up to date (${now})`),
    failed: pick("暂时没连上，记录都在这个浏览器里，之后会自动再试。", "No connection right now. Everything is safe in this browser, and it will try again."),
    outdated: pick("网站有新版本，刷新页面后才能同步。", "There is a newer version of this site. Reload the page to sync."),
  }[next];
  again.disabled = next === "syncing";
}

async function signIn(provider: "github" | "google") {
  // Back to this page, without the puzzle, which is stored.
  const { error } = await auth.signInWithOAuth({
    provider,
    options: { redirectTo: location.origin + location.pathname },
  });
  if (error) statusText.textContent = pick("没能打开登录页，请再试一次", "The sign-in page did not open. Try again.");
}

async function finishSignIn({ code }: Returned) {
  if (!code) {
    tell(pick("没有登录，记录仍保存在这个浏览器里", "You are not signed in. Everything is still saved in this browser."));
    if (await currentUser()) await welcome();
    return;
  }
  const { error } = await auth.exchangeCodeForSession(code);
  if (error) {
    console.warn(error);
    tell(pick("登录没成功，请再试一次", "Signing in did not work. Try again."));
    if (await currentUser()) await welcome();
    return;
  }
  if (await welcome()) tell(pick("已登录，记录会自动同步", "You are signed in, and your games are synced."));
}

/** Synchronizes, unless the player decides against it. */
async function welcome(): Promise<boolean> {
  const user = await currentUser();
  if (!user) return false;
  await showUser();
  const last = lastPlayer();
  if (last !== undefined && last !== user.id) {
    const joins = await ask({
      title: pick("要合并记录吗？", "Combine the records?"),
      text: pick(
        "这个浏览器里有另一个账号的记录。可以合并到现在的账号，也可以清掉它们，换成现在账号的记录。",
        "This browser has the records of another account. You can add them to this account, or clear them and use the records of this one.",
      ),
      yes: pick("合并", "Combine"),
      no: pick("换成这个账号的", "Use this account's"),
    });
    if (joins === null) {
      await signOut();
      return false;
    }
    forgetPlayer();
    if (!joins) {
      const keys = [...Object.values(GAME_KEYS), LEARNED_KEY, "rsdoku.stats", "rsdoku.records", "rsdoku.achievements", "rsdoku.settings", "rsdoku.last"];
      for (const key of keys) localStorage.removeItem(key);
      location.reload();
      return false;
    }
  }
  await sync();
  return true;
}

async function signOut() {
  await sync();
  await auth.signOut({ scope: "local" });
  status = "idle";
  dialog.close();
  mark(false);
  tell(pick("已退出，记录还留在这个浏览器里", "You are signed out. Your records stay in this browser."));
}

async function removeAccount() {
  dialog.close();
  const isSure = await ask({
    title: pick("删除账号和云端数据？", "Delete your account?"),
    text: pick(
      "账号和云端的记录会立即删除，无法恢复。这个浏览器里的记录会留下。",
      "Your account and everything saved in the cloud are deleted at once and cannot be recovered. The records in this browser stay.",
    ),
    yes: pick("删除", "Delete"),
    no: pick("取消", "Cancel"),
  });
  const player = isSure ? await currentPlayer() : null;
  if (!player) return;
  try {
    await deleteAccount(player);
  } catch (error) {
    console.warn(error);
    tell(pick("没删成功，请检查网络后再试", "It could not be deleted. Check your connection and try again."));
    return;
  }
  await leave();
  tell(pick("账号和云端数据已删除", "Your account and its data are deleted."));
}

/** Goes on as a guest after the account is gone. */
async function leave() {
  forgetPlayer();
  await auth.signOut({ scope: "local" });
  status = "idle";
  mark(false);
}

/** Asks which of two unfinished games to keep. */
async function settle(conflicts: Conflict[]) {
  // The board shows one of them.
  if (!document.querySelector("#play-page")) return;
  // The player may have asked for this there.
  dialog.close();
  let isSettled = false;
  for (const conflict of conflicts) {
    const { slot, here, there } = conflict;
    const id = `${slot} ${here.game.puzzle()} ${there.game.puzzle()}`;
    if (asked.has(id) || document.querySelector("dialog[open]")) continue;
    asked.add(id);
    const describe = ({ game, date }: Conflict["here"]) => {
      const name = date ? nameDate(date) : pick(...nameLevel(game.difficulty(), kindOf(game)));
      const filled = game.digits().filter(Boolean).length;
      return pick(`${name}（已有 ${filled} 格）`, `${name}, ${filled} cells filled`);
    };
    const takesThere = await ask({
      title: pick("继续哪一局？", "Which game do you want to keep?"),
      text: pick(
        `云端有一局没做完：${describe(there)}。这里也有一局：${describe(here)}。只能留一局，另一局无法找回。`,
        `There is an unfinished game in the cloud (${describe(there)}) and one here (${describe(here)}). Only one can stay. The other cannot be recovered.`,
      ),
      yes: pick("云端那局", "The one in the cloud"),
      no: pick("这里这局", "The one here"),
    });
    if (takesThere === null) continue;
    resolve(conflict, takesThere ? "there" : "here");
    isSettled = true;
  }
  if (isSettled) await sync();
}
