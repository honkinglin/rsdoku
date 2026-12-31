import { element } from "./dom";

/** Asks a question with two answers. Returns null if it is dismissed, or if
    another one is still open. */
export function ask(question: { title: string; text: string; yes: string; no: string }): Promise<boolean | null> {
  const dialog = element<HTMLDialogElement>("ask-dialog");
  if (dialog.open) return Promise.resolve(null);
  element("ask-title").textContent = question.title;
  element("ask-text").textContent = question.text;
  element("ask-yes").textContent = question.yes;
  element("ask-no").textContent = question.no;
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener(
      "close",
      () => resolve(dialog.returnValue === "" ? null : dialog.returnValue === "yes"),
      { once: true },
    );
  });
}
