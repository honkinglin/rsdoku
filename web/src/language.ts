const KEY = "rsdoku.language";

/** The page starts in the language that the script in index.html chose. Fixed
    text is there in both languages, and the style sheet hides one of them. */
export function isChinese(): boolean {
  return document.documentElement.lang.startsWith("zh");
}

export function pick<T>(chinese: T, english: T): T {
  return isChinese() ? chinese : english;
}

export function switchLanguage() {
  const language = pick("en", "zh-CN");
  document.documentElement.lang = language;
  try {
    localStorage.setItem(KEY, language);
  } catch {
    // It still applies until the page is closed.
  }
}
