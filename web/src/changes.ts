// Imports nothing, so that the tests can load it without a build.

/** There once this browser has been synchronized with an account. */
export const SYNC_KEY = "rsdoku.sync";
const UNSYNCED_KEY = "rsdoku.unsynced";
export const CHANGE_EVENT = "rsdoku:change";

/** Stores something that belongs to a player's save, and remembers that the
    copy in the cloud, if there is one, is now behind. */
export function put(key: string, value: string) {
  if (localStorage.getItem(key) === value) return;
  localStorage.setItem(key, value);
  if (localStorage.getItem(SYNC_KEY) === null) return;
  setUnsynced(true);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function isUnsynced(): boolean {
  return localStorage.getItem(UNSYNCED_KEY) !== null;
}

export function setUnsynced(value: boolean) {
  if (value) localStorage.setItem(UNSYNCED_KEY, "1");
  else localStorage.removeItem(UNSYNCED_KEY);
}
