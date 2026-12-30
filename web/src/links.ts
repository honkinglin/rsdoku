import { pick } from "./language";

/** The home page, seen from this one. Lessons are in folders below it. */
const ROOT = new URL(document.documentElement.dataset.root ?? "./", location.href);

/** The address of a file of the site. */
export function siteUrl(path: string): string {
  return new URL(path, ROOT).href;
}

/** A lesson in the current language, or without a name the list of them. */
export function lessonUrl(id = ""): string {
  return siteUrl(`${pick("zh", "en")}/learn/${id ? `${id}/` : ""}`);
}
