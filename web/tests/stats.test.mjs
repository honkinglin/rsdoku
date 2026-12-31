import assert from "node:assert/strict";
import { test } from "node:test";
import { addWin, currentStreak, formatTime, mergeStats, noStats, parseStats } from "../src/stats.ts";

const daily = (date) => ({ category: "daily", seconds: 60, hinted: false, date });

test("best times only count without hints", () => {
  const stats = noStats();
  assert.equal(addWin(stats, { category: "hard", seconds: 90, hinted: true }), false);
  assert.equal(addWin(stats, { category: "hard", hinted: false }), false);
  assert.deepEqual(stats.tallies.hard, { solved: 2 });
  assert.equal(addWin(stats, { category: "hard", seconds: 100.9, hinted: false }), false, "the first");
  assert.equal(addWin(stats, { category: "hard", seconds: 100.2, hinted: false }), false, "a tie");
  assert.equal(addWin(stats, { category: "hard", seconds: 80, hinted: false }), true);
  assert.deepEqual(stats.tallies.hard, { solved: 5, best: 80 });
  assert.deepEqual(stats.tallies.easy, { solved: 0 });
});

test("streaks of daily puzzles", () => {
  const stats = noStats();
  // Over the end of a year and a leap day.
  for (const date of ["2027-12-31", "2028-01-01"]) addWin(stats, daily(date));
  assert.equal(stats.streak.length, 2);
  for (const date of ["2028-02-28", "2028-02-29", "2028-03-01"]) addWin(stats, daily(date));
  assert.deepEqual(stats.streak, { last: "2028-03-01", length: 3, longest: 3 });
  assert.equal(currentStreak(stats, "2028-03-01"), 3);
  assert.equal(currentStreak(stats, "2028-03-02"), 3, "today's can still be solved");
  assert.equal(currentStreak(stats, "2028-03-03"), 0);
  addWin(stats, daily("2028-03-05"));
  assert.deepEqual(stats.streak, { last: "2028-03-05", length: 1, longest: 3 });
  assert.equal(currentStreak(noStats(), "2028-03-05"), 0);
});

test("statistics survive being saved, and damage", () => {
  const stats = noStats();
  addWin(stats, daily("2028-03-01"));
  assert.deepEqual(parseStats(JSON.stringify(stats)), stats);
  for (const text of [null, "", "{", "null", "3", '{"tallies":{"easy":{"solved":-1,"best":"x"}},"streak":{"last":5}}']) {
    assert.deepEqual(parseStats(text), noStats());
  }
});

test("times", () => {
  assert.deepEqual([0, 9.9, 65, 3599, 3600, 3723].map(formatTime), [
    "0:00", "0:09", "1:05", "59:59", "1:00:00", "1:02:03",
  ]);
});

test("days are remembered, and count once", () => {
  const stats = noStats();
  addWin(stats, daily("2028-03-05"));
  addWin(stats, { ...daily("2028-03-03"), late: true });
  assert.deepEqual(stats.days, ["2028-03-03", "2028-03-05"]);
  assert.equal(addWin(stats, { ...daily("2028-03-03"), seconds: 1, late: true }), false);
  assert.deepEqual(stats.tallies.daily, { solved: 2, best: 60 });
  assert.deepEqual(parseStats(JSON.stringify(stats)), stats);
});

test("catching up does not extend a streak", () => {
  const stats = noStats();
  addWin(stats, daily("2028-03-01"));
  addWin(stats, { ...daily("2028-03-02"), late: true });
  assert.deepEqual(stats.streak, { last: "2028-03-01", length: 1, longest: 1 });
});

test("statistics from before days were kept", () => {
  const read = (saved) => parseStats(JSON.stringify(saved)).days;
  const streak = { last: "2028-03-01", length: 3, longest: 5 };
  assert.deepEqual(read({ streak }), ["2028-02-28", "2028-02-29", "2028-03-01"]);
  assert.deepEqual(read({ streak, days: ["2028-03-01", "x", 5, "2028-02-30", "2028-03-01"] }), ["2028-03-01"]);
  assert.deepEqual(read({ streak, days: "x" }), []);
  assert.ok(read({ streak: { ...streak, length: 2 ** 50 } }).length < 5000);
});

test("a backup never takes anything away", () => {
  const here = noStats();
  for (const date of ["2028-03-01", "2028-03-02"]) addWin(here, daily(date));
  addWin(here, { category: "easy", seconds: 100, hinted: false });
  const backup = noStats();
  for (const date of ["2028-01-01", "2028-01-02", "2028-01-03"]) addWin(backup, daily(date));
  addWin(backup, { category: "easy", seconds: 80, hinted: false });
  addWin(backup, { category: "hard", hinted: true });

  const merged = mergeStats(here, backup);
  assert.deepEqual(merged, mergeStats(backup, here));
  assert.deepEqual(merged.tallies.easy, { solved: 1, best: 80 });
  assert.deepEqual(merged.tallies.hard, { solved: 1 });
  assert.equal(merged.tallies.daily.solved, 5);
  assert.equal(merged.days.length, 5);
  assert.deepEqual(merged.streak, { last: "2028-03-02", length: 2, longest: 3 });
  // Restoring twice changes nothing more.
  assert.deepEqual(mergeStats(merged, backup), merged);
  assert.deepEqual(mergeStats(noStats(), backup), backup);
});
