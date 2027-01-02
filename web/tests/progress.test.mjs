import assert from "node:assert/strict";
import { test } from "node:test";
import { ACHIEVEMENTS, LESSON_IDS, mergeEarned, newlyEarned, parseEarned } from "../src/achievements.ts";
import { LESSONS } from "../src/curriculum.ts";
import { SKILLS } from "../src/lesson-names.ts";
import { MOST_RECORDS, compareTimes, mergeRecords, parseRecords } from "../src/records.ts";
import { addWin, noStats } from "../src/stats.ts";

const game = (at, seconds, more) => ({ at, category: "easy", seconds, ...more });
const deeds = (more) => ({ stats: noStats(), records: [], lessons: new Set(), ...more });
const idsFor = (more) => newlyEarned({}, deeds(more)).map(({ id }) => id);

test("records survive being saved, and damage", () => {
  const records = [
    game(1, 60),
    { at: 2, category: "daily", seconds: 90, hinted: true, date: "2028-03-01" },
    { at: 3, category: "master", best: true, seconds: 5, skill: "XyChain" },
    { at: 4, category: "hard" },
    { at: 5, category: "diagonal-hard", seconds: 7 },
  ];
  assert.deepEqual(parseRecords(JSON.stringify(records)), records);
  const damaged = [null, 5, {}, { at: "x", category: "easy" }, { at: 1, category: "none" }, { at: 1e300, category: "easy" }];
  assert.deepEqual(parseRecords(JSON.stringify([...damaged, records[0]])), [records[0]]);
  assert.deepEqual(parseRecords('[{"at":1,"category":"easy","seconds":-4,"date":"2028-02-30"}]'), [{ at: 1, category: "easy" }]);
  for (const text of [null, "", "{", "null", "3", "{}"]) assert.deepEqual(parseRecords(text), []);
});

test("records from two devices are combined once, in order", () => {
  const [a, b, c] = [game(1, 10), game(2, 20), game(3, 30)];
  assert.deepEqual(mergeRecords([a, c], [b, c]), [a, b, c]);
  assert.deepEqual(mergeRecords([b, c], [a, c]), [a, b, c]);
  const many = Array.from({ length: MOST_RECORDS + 5 }, (_, at) => game(at, 1));
  const kept = mergeRecords(many, []);
  assert.equal(kept.length, MOST_RECORDS);
  assert.equal(kept.at(-1).at, MOST_RECORDS + 4);
  // A backup may take a megabyte.
  const longest = many.map(({ at }) => ({ at: 4e12 + at, category: "daily", seconds: 99999, hinted: true, best: true, date: "2028-03-01", skill: "UniqueRectangle", used: 32767, told: 32767 }));
  assert.ok(JSON.stringify(mergeRecords(longest, [])).length < 700_000);
});

test("times are compared without the games that took hints", () => {
  const times = (list) => compareTimes(list.map((seconds, at) => game(at, seconds)));
  assert.equal(times([1, 2, 3, 4]), null);
  assert.deepEqual(times([10, 20, 30, 40, 50]), { recent: 30 });
  assert.deepEqual(times([999, 100, 100, 100, 100, 100, 80, 80, 80, 80, 80]), { recent: 80, change: -20 });
  assert.equal(compareTimes([...Array(9)].map((_, at) => game(at, 5, { hinted: at > 3 }))), null);
});

test("lessons and techniques in achievements are those of the site", () => {
  assert.deepEqual(LESSON_IDS, LESSONS.map(({ id }) => id));
  assert.equal(new Set(ACHIEVEMENTS.map(({ id }) => id)).size, ACHIEVEMENTS.length);
  assert.equal(new Set(ACHIEVEMENTS.map(({ badge }) => badge)).size, ACHIEVEMENTS.length);
  for (const { badge } of ACHIEVEMENTS) assert.match(badge, /^[0-3]{9}$/);
});

test("achievements are earned when they are due", () => {
  assert.deepEqual(idsFor({}), []);
  const hinted = noStats();
  addWin(hinted, { category: "master", seconds: 60, hinted: true });
  assert.deepEqual(idsFor({ stats: hinted }), ["first"]);
  addWin(hinted, { category: "master", seconds: 60, hinted: false });
  assert.deepEqual(idsFor({ stats: hinted }), ["first", "solo", "master"]);

  const diagonal = noStats();
  addWin(diagonal, { category: "diagonal-hard", seconds: 60, hinted: false });
  assert.deepEqual(idsFor({ stats: diagonal }), ["first", "solo", "hard", "diagonal"]);

  // A small puzzle is no match for a hard one.
  const mini = noStats();
  addWin(mini, { category: "mini-hard", seconds: 60, hinted: false });
  assert.deepEqual(idsFor({ stats: mini }), ["first", "solo", "mini"]);

  const streak = noStats();
  for (let day = 1; day <= 6; day += 1) addWin(streak, { category: "daily", hinted: true, date: `2028-03-0${day}` });
  assert.deepEqual(idsFor({ stats: streak }), ["first"]);
  addWin(streak, { category: "daily", hinted: true, date: "2028-03-07" });
  assert.deepEqual(idsFor({ stats: streak }), ["first", "week"]);

  assert.deepEqual(idsFor({ lessons: new Set(LESSON_IDS.slice(0, 4)) }), ["basics"]);
  assert.deepEqual(idsFor({ lessons: new Set(LESSON_IDS) }), ["basics", "lessons"]);
  const practiced = SKILLS.map((skill, at) => game(at, 9, { skill }));
  assert.deepEqual(idsFor({ records: practiced.slice(1).concat(game(50, 1, { skill: "none" })) }), []);
  assert.deepEqual(idsFor({ records: practiced }), ["skills"]);
  assert.deepEqual(idsFor({ records: [game(1, 1, { best: true })] }), ["record"]);
  assert.deepEqual(newlyEarned({ record: "" }, deeds({ records: [game(1, 1, { best: true })] })), []);
});

test("earned achievements are kept, with the first day that is known", () => {
  assert.deepEqual(parseEarned('{"first":"","solo":"2028-03-01","hard":"x","unknown":"2028-03-01"}'), { first: "", solo: "2028-03-01" });
  for (const text of [null, "", "{", "null", "3", "[]"]) assert.deepEqual(parseEarned(text), {});
  const one = { first: "", solo: "2028-03-02", week: "" };
  const other = { first: "2028-01-01", solo: "2028-03-01", hard: "" };
  const merged = { first: "2028-01-01", solo: "2028-03-01", week: "", hard: "" };
  assert.deepEqual(mergeEarned(one, other), merged);
  assert.deepEqual(mergeEarned(other, one), merged);
});
