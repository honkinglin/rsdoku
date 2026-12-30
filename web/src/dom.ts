export function element<T extends Element = HTMLElement>(id: string): T {
  const found = document.querySelector<T>(`#${id}`);
  if (!found) throw new Error(`missing #${id}`);
  return found;
}

/** Calls back with the value of the button pressed in a dialog. Dismissing it,
    such as with Escape, does nothing. */
export function onChoice(dialog: HTMLDialogElement, callback: (choice: string) => void) {
  // Not the "close" event, which can arrive after the dialog is open again.
  dialog.addEventListener("submit", (event) => {
    if (event.submitter instanceof HTMLButtonElement) callback(event.submitter.value);
  });
}
