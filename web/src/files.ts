export function canShareFile(file: File): boolean {
  return !!navigator.canShare?.({ files: [file] });
}

export function download(file: File) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  // Some browsers start the download a little later.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
