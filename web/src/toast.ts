import type { Achievement } from "./achievements";
import { badgeImage } from "./badge";
import { pick } from "./language";

/** Tells about new achievements for a few seconds. */
export function announce(earned: Achievement[]) {
  const [first] = earned;
  if (!first) return;
  const names = earned.map(({ title }) => pick(...title)).join(pick("、", ", "));
  tell(pick("新成就：", "New achievement: ") + names, badgeImage(first.badge));
}

/** Shows a message for a few seconds. */
export function tell(text: string, ...before: Node[]) {
  document.querySelector("#toast")?.remove();
  const toast = document.createElement("div");
  toast.id = "toast";
  toast.setAttribute("role", "status");
  document.body.append(toast);
  toast.append(...before, text);
  setTimeout(() => toast.remove(), 6000);
}
