const KEY = "rsdoku.theme";
const COLORS = { light: "#f4f6fb", dark: "#11141d" };
type Theme = keyof typeof COLORS;

const system = matchMedia("(prefers-color-scheme: dark)");
const systemTheme = (): Theme => (system.matches ? "dark" : "light");

/** The script in index.html has already set the theme that the page starts with. */
export function isDark(): boolean {
  return document.documentElement.dataset.theme === "dark";
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COLORS[theme]);
}

export function startTheme(onChange: () => void) {
  apply(isDark() ? "dark" : "light");
  system.addEventListener("change", () => {
    try {
      if (localStorage.getItem(KEY)) return;
    } catch {
      // Nothing can have been chosen for good.
    }
    apply(systemTheme());
    onChange();
  });
}

/** Choosing what the system uses goes back to following it. */
export function switchTheme() {
  const theme = isDark() ? "light" : "dark";
  apply(theme);
  try {
    if (theme === systemTheme()) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // It still applies until the page is closed.
  }
}
