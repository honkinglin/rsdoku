import { pick } from "./language";
import { localizeLinks } from "./links";

export function applyLanguage() {
  document.title = pick("找不到这个页面 | rsdoku", "Page not found | rsdoku");
  localizeLinks();
}

/** The page is all there from the start. */
export async function start() {}
