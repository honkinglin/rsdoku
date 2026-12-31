import { pick } from "./language";

/** The home page, seen from this one. Lessons are in folders below it. */
const ROOT = new URL(document.documentElement.dataset.root ?? "./", document.baseURI);

/** The address of a file of the site. */
export function siteUrl(path: string): string {
  return new URL(path, ROOT).href;
}

/** A lesson in the current language, or without a name the list of them. */
export function lessonUrl(id = ""): string {
  return siteUrl(`${pick("zh", "en")}/learn/${id ? `${id}/` : ""}`);
}

/** Points links to pages that exist once for each language to the current one. */
export function localizeLinks() {
  const paths = { lessons: "learn", solver: "solver", print: "print", privacy: "privacy" };
  for (const [name, path] of Object.entries(paths)) {
    for (const link of document.querySelectorAll<HTMLAnchorElement>(`a.to-${name}`)) {
      link.href = siteUrl(`${pick("zh", "en")}/${path}/`);
    }
  }
}
