import { element } from "./dom";
import { canShareFile, download } from "./files";
import { pick } from "./language";

const dialog = element<HTMLDialogElement>("share-dialog");
const image = element<HTMLImageElement>("share-image");
const status = element("share-status");
const send = element<HTMLButtonElement>("share-send");
const save = element<HTMLButtonElement>("share-save");
const copyImage = element<HTMLButtonElement>("share-copy");
const copyLink = element<HTMLButtonElement>("share-link");

interface Shared {
  file: File;
  /** What the image shows, for those who cannot see it and to go with it. */
  text: string;
  link: string;
}

let shared: Shared | null = null;

/** Shows an image with ways to pass it on. Nothing leaves the device until the
    player chooses one. */
export async function openImage(canvas: HTMLCanvasElement, name: string, text: string, link: string, linkLabel: string) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return;
  const file = new File([blob], `${name}.png`, { type: "image/png" });
  shared = { file, text, link };
  // Not a blob address, which some apps cannot save with a long press.
  image.src = canvas.toDataURL("image/png");
  image.alt = text;
  status.textContent = "";
  copyLink.textContent = linkLabel;
  send.hidden = !canShareFile(file);
  save.classList.toggle("primary", send.hidden);
  copyImage.hidden = !("ClipboardItem" in window && navigator.clipboard);
  dialog.showModal();
}

send.addEventListener("click", async () => {
  if (!shared) return;
  const { file, text, link } = shared;
  try {
    await navigator.share({ files: [file], text: `${text} ${link}` });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    say(pick("没能打开分享，可以先保存图片", "Sharing did not work. You can save the image instead."));
  }
});

save.addEventListener("click", () => {
  if (shared) download(shared.file);
});

copyImage.addEventListener("click", async () => {
  if (!shared) return;
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": shared.file })]);
    say(pick("图片已复制", "Image copied"));
  } catch {
    say(pick("浏览器不允许复制图片，可以先保存", "This browser does not allow copying it. You can save it instead."));
  }
});

copyLink.addEventListener("click", async () => {
  if (!shared) return;
  try {
    await navigator.clipboard.writeText(shared.link);
    say(pick("链接已复制", "Link copied"));
  } catch {
    prompt(pick("复制这个链接", "Copy this link"), shared.link);
  }
});

function say(text: string) {
  status.textContent = text;
}
