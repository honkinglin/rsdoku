import type { Achievement } from "./achievements";
import { badgeImage } from "./badge";
import { pick } from "./language";

/** Tells about new achievements for a few seconds. */
export function announce(earned: Achievement[]) {
  const [first] = earned;
  if (!first) return;
  document.querySelector("#toast")?.remove();
  const toast = document.createElement("div");
  toast.id = "toast";
  toast.setAttribute("role", "status");
  document.body.append(toast);
  const names = earned.map(({ title }) => pick(...title)).join(pick("、", ", "));
  toast.append(badgeImage(first.badge), pick("新成就：", "New achievement: ") + names);
  setTimeout(() => toast.remove(), 6000);
}
