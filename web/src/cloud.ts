/** The project at Supabase. Both are public: what players can reach is up to
    the rules in supabase/schema.sql. */
export const CLOUD = "https://amadwiilzzpxtwwyemje.supabase.co";
export const CLOUD_KEY = "sb_publishable_-mqr-APjdl-z8QZSsHq3hA_mQSTqas_";
export const AUTH_KEY = "rsdoku.auth";

/** Accounts belong to one address. The script in index.html decides. */
export function canSignIn(): boolean {
  return "login" in document.documentElement.dataset;
}

/** Whether someone was signed in last time. */
export function isSignedIn(): boolean {
  try {
    return canSignIn() && localStorage.getItem(AUTH_KEY) !== null;
  } catch {
    return false;
  }
}

export interface Returned {
  code?: string;
  /** Such as "access_denied", if the player changed their mind. */
  error?: string;
}

/** Takes what GitHub or Google sent the player back with out of the address,
    before anything else sees it. */
export function takeReturn(): Returned | null {
  if (!canSignIn()) return null;
  const url = new URL(location.href);
  const inHash = new URLSearchParams(url.hash.slice(1));
  const code = url.searchParams.get("code") ?? undefined;
  const error = url.searchParams.get("error") ?? inHash.get("error") ?? undefined;
  if (!code && !error) return null;
  history.replaceState(null, "", url.pathname + (inHash.has("error") ? "" : url.hash));
  return { code, error };
}
