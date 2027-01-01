// Works without a browser or a build, for the tests.
import { isDate } from "./dates.ts";
import { type Bilingual, SKILLS, slug } from "./lesson-names.ts";
import type { GameRecord } from "./records.ts";
import { ALL_CATEGORIES, type Category, type Stats } from "./stats.ts";

/** What the player has done, which decides on the achievements. */
export interface Deeds {
  stats: Stats;
  records: GameRecord[];
  lessons: Set<string>;
}

export interface Achievement {
  id: string;
  title: Bilingual;
  /** What it takes. */
  how: Bilingual;
  /** The nine cells of its badge: empty, blue, yellow or dark. */
  badge: string;
  target: number;
  /** How far the player is, which may be past the target. */
  progress: (deeds: Deeds) => number;
}

const BASICS = ["rules", "start", "hidden-single", "naked-single"];
/** The same as in the curriculum, which is too long to load with the game. */
export const LESSON_IDS = ["rules", "start", ...SKILLS.map(slug), "mini", "diagonal"];

const countLessons = (ids: string[]) => ({ lessons }: Deeds) => ids.filter((id) => lessons.has(id)).length;
/** Only games without hints have a best time. */
const solo = (...categories: Category[]) => ({ stats }: Deeds) =>
  categories.some((category) => stats.tallies[category].best !== undefined) ? 1 : 0;
const countSolved = ({ stats }: Deeds) => Object.values(stats.tallies).reduce((sum, { solved }) => sum + solved, 0);
/** In another way to play, at any level. */
const countKind = (kind: "mini" | "diagonal") => ({ stats }: Deeds) =>
  ALL_CATEGORIES.filter((category) => category.startsWith(kind)).reduce((sum, category) => sum + stats.tallies[category].solved, 0);
const longestStreak = ({ stats }: Deeds) => stats.streak.longest;

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: "first",
    title: ["第一局", "First win"],
    how: ["完成任意一局", "Solve any puzzle"],
    badge: "000010000",
    target: 1,
    progress: countSolved,
  },
  {
    id: "solo",
    title: ["靠自己", "On your own"],
    how: ["不用提示完成一局", "Solve a puzzle without hints"],
    badge: "010010010",
    target: 1,
    progress: solo(...ALL_CATEGORIES),
  },
  {
    id: "basics",
    title: ["入门", "The basics"],
    how: ["学完前 4 课", "Finish the first 4 lessons"],
    badge: "110110000",
    target: BASICS.length,
    progress: countLessons(BASICS),
  },
  {
    id: "record",
    title: ["超越自己", "Personal best"],
    how: ["打破自己的最佳用时", "Beat your own best time"],
    badge: "001011112",
    target: 1,
    progress: ({ records }) => records.filter(({ best }) => best).length,
  },
  {
    id: "hard",
    title: ["渐入佳境", "Getting serious"],
    how: ["不用提示完成一局困难题", "Solve a hard puzzle without hints"],
    badge: "100010001",
    target: 1,
    progress: solo("hard", "diagonal-hard"),
  },
  {
    id: "expert",
    title: ["专家", "Expert"],
    how: ["不用提示完成一局专家题", "Solve an expert puzzle without hints"],
    badge: "101010101",
    target: 1,
    progress: solo("expert", "diagonal-expert"),
  },
  {
    id: "master",
    title: ["大师", "Master"],
    how: ["不用提示完成一局大师题", "Solve a master puzzle without hints"],
    badge: "111121111",
    target: 1,
    progress: solo("master", "diagonal-master"),
  },
  {
    id: "mini",
    title: ["小试身手", "Small beginnings"],
    how: ["完成一局 6×6 数独", "Solve a 6×6 Sudoku"],
    badge: "000011012",
    target: 1,
    progress: countKind("mini"),
  },
  {
    id: "diagonal",
    title: ["斜着想", "Thinking diagonally"],
    how: ["完成一局对角线数独", "Solve a diagonal Sudoku"],
    badge: "101020101",
    target: 1,
    progress: countKind("diagonal"),
  },
  {
    id: "week",
    title: ["坚持一周", "A full week"],
    how: ["每日一题连续完成 7 天", "Solve the daily puzzle 7 days in a row"],
    badge: "111111200",
    target: 7,
    progress: longestStreak,
  },
  {
    id: "month",
    title: ["坚持一月", "A full month"],
    how: ["每日一题连续完成 30 天", "Solve the daily puzzle 30 days in a row"],
    badge: "111111112",
    target: 30,
    progress: longestStreak,
  },
  {
    id: "lessons",
    title: ["学成", "Graduate"],
    how: [`学完全部 ${LESSON_IDS.length} 课`, `Finish all ${LESSON_IDS.length} lessons`],
    badge: "222131333",
    target: LESSON_IDS.length,
    progress: countLessons(LESSON_IDS),
  },
  {
    id: "skills",
    title: ["样样精通", "All-rounder"],
    how: ["每个技巧都做完一局练习题", "Solve a practice puzzle for every technique"],
    badge: "121212121",
    target: SKILLS.length,
    progress: ({ records }) => new Set(records.map(({ skill }) => skill).filter((name) => SKILLS.some((it) => it === name))).size,
  },
  {
    id: "hundred",
    title: ["一百局", "One hundred"],
    how: ["累计完成 100 局", "Solve 100 puzzles"],
    badge: "313121313",
    target: 100,
    progress: countSolved,
  },
];

/** The achievements someone has, with the day each was earned. The day is empty
    for what was done before achievements were kept. They are never lost, even if
    old records are. */
export type Earned = Record<string, string>;

export function parseEarned(text: string | null): Earned {
  const earned: Earned = {};
  try {
    const saved = JSON.parse(text ?? "{}");
    for (const { id } of ACHIEVEMENTS) {
      const day: unknown = saved?.[id];
      if (day === "" || isDate(day)) earned[id] = day;
    }
  } catch {
    // Most of them can be worked out again.
  }
  return earned;
}

/** Combines what was earned on two devices. The first day counts, and one that
    is known more than one that is not. */
export function mergeEarned(one: Earned, other: Earned): Earned {
  const merged: Earned = { ...one };
  for (const [id, day] of Object.entries(other)) {
    const here = merged[id];
    if (!here || (day && day < here)) merged[id] = day || here || "";
  }
  return merged;
}

/** The achievements that are due, but not there yet. */
export function newlyEarned(earned: Earned, deeds: Deeds): Achievement[] {
  return ACHIEVEMENTS.filter(({ id, target, progress }) => !(id in earned) && progress(deeds) >= target);
}
