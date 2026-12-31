// Imports nothing, so that the tests can load it without a build.

/** How the player likes the game to work. */
export interface Settings {
  /** Mark wrong digits as soon as they are filled in. */
  mistakes: boolean;
  /** Choose a digit first, then the cells to put it in. */
  digitFirst: boolean;
  clock: boolean;
}

const DEFAULTS: Settings = { mistakes: false, digitFirst: false, clock: true };
const KEY = "rsdoku.settings";

/** Reads what `JSON.stringify` made of settings. Whatever makes no sense is
    left at its default. */
export function parseSettings(text: string | null): Settings {
  const settings = { ...DEFAULTS };
  let saved;
  try {
    saved = JSON.parse(text ?? "null");
  } catch {
    return settings;
  }
  for (const name of Object.keys(settings) as (keyof Settings)[]) {
    if (typeof saved?.[name] === "boolean") settings[name] = saved[name];
  }
  return settings;
}

export function readSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return parseSettings(null);
  }
}

export function storeSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // They still apply until the page is closed.
  }
}
