/** The nine cells of a badge as an image. The page's colors apply. */
export function badgeImage(badge: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "badge");
  svg.setAttribute("viewBox", "0 0 26 26");
  svg.setAttribute("aria-hidden", "true");
  [...badge].forEach((kind, index) => {
    const cell = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    cell.setAttribute("class", `badge-${kind}`);
    cell.setAttribute("x", String((index % 3) * 9));
    cell.setAttribute("y", String(Math.floor(index / 3) * 9));
    cell.setAttribute("width", "8");
    cell.setAttribute("height", "8");
    svg.append(cell);
  });
  return svg;
}
