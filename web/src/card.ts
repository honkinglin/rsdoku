import { type Achievement } from "./achievements";
import { nameDate } from "./daily";
import { pick } from "./language";
import { sizeOf, splitPuzzle } from "./puzzle-text";
import { formatTime } from "./stats";

// Always in light colors, whatever the player prefers: others will see it.
const INK = "#1a2138";
const QUIET = "#566079";
const BLUE = "#2747d4";
const YELLOW = "#ffd84d";
const PAPER = "#ffffff";
const PAGE = "#edf1fb";
const EMPTY = "#dfe5f3";
const THIN = "#bcc5d8";
const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 90;
const TEXT = '"Atkinson Hyperlegible", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';

export interface Result {
  /** The clues, as in links. The solution stays a secret. */
  puzzle: string;
  /** Such as "Master Sudoku". */
  level: string;
  seconds?: number;
  hinted: boolean;
}

/** An image of a solved puzzle to pass on. */
export function drawResult({ puzzle, level, seconds, hinted }: Result): Promise<HTMLCanvasElement> {
  return draw((context) => {
    write(context, level, 250, 54, INK, 700);
    write(context, seconds === undefined ? pick("完成！", "Solved!") : formatTime(seconds), 395, 150, BLUE, 700, "system-ui, sans-serif");
    write(context, hinted ? pick("用了提示", "With hints") : pick("没用提示", "Without hints"), 465, 40, QUIET);
    drawBoard(context, puzzle, (WIDTH - 640) / 2, 520, 640);
  }, pick("你能多快？", "How fast are you?"));
}

/** An image of an achievement to pass on. */
export function drawAchievement({ badge, title, how }: Achievement, day: string): Promise<HTMLCanvasElement> {
  return draw((context) => {
    drawCells(context, badge, (WIDTH - 494) / 2, 260, 494);
    write(context, pick(...title), 910, 96, INK, 700);
    write(context, pick(...how), 990, 44, QUIET);
    if (day) write(context, nameDate(day), 1055, 36, QUIET);
  }, pick("一起来玩数独", "Come and play Sudoku"));
}

async function draw(content: (context: CanvasRenderingContext2D) => void, invitation: string) {
  // Text drawn before its font is there would be in another one.
  await Promise.all([400, 700].map((weight) => document.fonts.load(`${weight} 40px "Atkinson Hyperlegible"`)));
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.fillStyle = PAGE;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = PAPER;
  context.beginPath();
  context.roundRect(40, 40, WIDTH - 80, HEIGHT - 80, 36);
  context.fill();
  drawCells(context, "333313233", MARGIN, 88, 64);
  context.textAlign = "left";
  context.fillStyle = INK;
  context.font = `700 50px ${TEXT}`;
  context.fillText("rsdoku", MARGIN + 86, 138);
  content(context);
  write(context, `${invitation}  rsdoku.vercel.app`, 1262, 38, QUIET);
  return canvas;
}

/** A line of text in the middle, made smaller if it is too long. */
function write(context: CanvasRenderingContext2D, text: string, y: number, size: number, color: string, weight = 400, font = TEXT) {
  const room = WIDTH - 2 * MARGIN;
  context.font = `${weight} ${size}px ${font}`;
  const { width } = context.measureText(text);
  if (width > room) context.font = `${weight} ${(size * room) / width}px ${font}`;
  context.fillStyle = color;
  context.textAlign = "center";
  context.fillText(text, WIDTH / 2, y);
}

/** The cells of a badge, as in badge.ts. */
function drawCells(context: CanvasRenderingContext2D, badge: string, left: number, top: number, size: number) {
  const unit = size / 26;
  [...badge].forEach((kind, index) => {
    context.fillStyle = [EMPTY, BLUE, YELLOW, INK][Number(kind)] ?? EMPTY;
    context.fillRect(left + (index % 3) * 9 * unit, top + Math.floor(index / 3) * 9 * unit, 8 * unit, 8 * unit);
  });
}

function drawBoard(context: CanvasRenderingContext2D, puzzle: string, left: number, top: number, size: number) {
  const { kind, cells } = splitPuzzle(puzzle);
  const count = sizeOf(kind);
  const cell = size / count;
  if (kind === "diagonal") {
    context.strokeStyle = THIN;
    context.lineWidth = 3;
    // As on the board, with gaps where the digits are.
    context.setLineDash([0.64 * cell, 0.7742 * cell]);
    context.lineDashOffset = 0.32 * cell;
    context.beginPath();
    context.moveTo(left, top);
    context.lineTo(left + size, top + size);
    context.moveTo(left + size, top);
    context.lineTo(left, top + size);
    context.stroke();
    context.setLineDash([]);
  }
  context.font = `400 ${cell * 0.62}px ${TEXT}`;
  context.fillStyle = INK;
  context.textAlign = "center";
  [...cells].forEach((digit, index) => {
    if (digit === "0") return;
    context.fillText(digit, left + ((index % 9) + 0.5) * cell, top + (Math.floor(index / 9) + 0.72) * cell);
  });
  const rowsInBox = kind === "mini" ? 2 : 3;
  // Heavy lines go on top.
  for (const [width, color] of [[2, THIN], [6, INK]] as const) {
    context.fillStyle = color;
    for (let index = 0; index <= count; index += 1) {
      const offset = index * cell - width / 2;
      const isHeavy = width === 6;
      if ((index % 3 === 0) === isHeavy) context.fillRect(left + offset, top - 3, width, size + 6);
      if ((index % rowsInBox === 0) === isHeavy) context.fillRect(left - 3, top + offset, size + 6, width);
    }
  }
}
