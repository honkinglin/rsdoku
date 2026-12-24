import { Game } from "../wasm/rsdoku_wasm.js";

const PREFIX = "#puzzle=";

/**
 * A link to the puzzle, without progress. It holds the clues rather than the
 * seed, so it keeps working if the generator changes.
 */
export function linkTo(game: Game): string {
  return new URL(PREFIX + game.puzzle(), location.href).href;
}

/** Reads and clears the puzzle in the address bar, if there is one. */
export function takeLinkedPuzzle(): Game | "none" | "invalid" {
  if (!location.hash.startsWith(PREFIX)) return "none";
  const text = location.hash.slice(PREFIX.length);
  // Otherwise reloading would open the link again.
  history.replaceState(null, "", location.pathname + location.search);
  try {
    return Game.fromPuzzle(text);
  } catch {
    return "invalid";
  }
}

/**
 * Opens the share sheet on touch devices and copies the link elsewhere. Returns
 * what to tell the player.
 */
export async function share(link: string): Promise<string> {
  if ("share" in navigator && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title: "数独", text: "来做这道数独", url: link });
      return "";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "";
      // Fall back to copying.
    }
  }
  try {
    await navigator.clipboard.writeText(link);
    return "链接已复制，打开就是这道题";
  } catch {
    prompt("复制这个链接", link);
    return "";
  }
}
