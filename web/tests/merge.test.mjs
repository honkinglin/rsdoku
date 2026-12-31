import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseGame, countSolved, isSame, mergeDevices, parseDevices } from "../src/merge.ts";
import { addWin, mergeStats, noStats } from "../src/stats.ts";

/** A device that solves easy games and hears from the cloud now and then. */
class Device {
  constructor(id, solved = 0) {
    Object.assign(this, { id, solved, devices: {}, total: null, fresh: 0 });
  }
  sync(cloud, newRecords = 0) {
    const tallies = noStats().tallies;
    tallies.easy.solved = this.solved;
    const devices = mergeDevices(this.devices, cloud.devices);
    Object.assign(this, countSolved(this.id, devices, this.total, tallies, { easy: newRecords }));
    this.solved = this.total.easy;
    cloud.devices = this.devices;
  }
}

test("games solved on two devices without a connection all count", () => {
  const cloud = { devices: {} };
  const [phone, laptop] = [new Device("phone", 10), new Device("laptop")];
  phone.sync(cloud);
  laptop.sync(cloud);
  assert.equal(laptop.solved, 10);
  phone.solved += 2;
  laptop.solved += 3;
  phone.sync(cloud);
  laptop.sync(cloud);
  phone.sync(cloud);
  assert.deepEqual([phone.solved, laptop.solved], [15, 15]);
});

test("a request whose answer got lost does not count twice", () => {
  const cloud = { devices: {} };
  const phone = new Device("phone", 4);
  phone.sync(cloud);
  phone.solved += 1;
  for (let time = 0; time < 3; time += 1) phone.sync(cloud);
  assert.equal(phone.solved, 5);
  // The cloud forgot everything.
  cloud.devices = {};
  phone.sync(cloud);
  assert.equal(phone.solved, 5);
});

test("a device that joins adds what the others cannot know", () => {
  const cloud = { devices: {} };
  new Device("phone", 10).sync(cloud);
  // The same history, from a backup.
  const copy = new Device("copy", 10);
  copy.sync(cloud);
  assert.equal(copy.solved, 10);
  // Three games on record that the cloud has not seen.
  const laptop = new Device("laptop", 3);
  laptop.sync(cloud, 3);
  assert.equal(laptop.solved, 13);
  // More than all the others together.
  const old = new Device("old", 50);
  old.sync(cloud);
  assert.equal(old.solved, 50);
});

test("damaged parts of devices are left out", () => {
  assert.deepEqual(parseDevices({ a: { easy: 3, hard: -1, daily: 4, x: 1 }, b: null, c: "x" }), { a: { easy: 3 }, b: {}, c: {} });
  for (const value of [null, undefined, 3, "x"]) assert.deepEqual(parseDevices(value), {});
});

test("the right game is kept", () => {
  const game = (puzzle, at, more) => ({ puzzle, at, seconds: 0, isUnfinished: true, ...more });
  assert.equal(chooseGame(undefined, undefined, undefined), "here");
  assert.equal(chooseGame(undefined, game("a", 1), undefined), "there");
  assert.equal(chooseGame(game("a", 1), undefined, 1), "here");
  // The same puzzle, played on elsewhere, or only looked at.
  assert.equal(chooseGame(game("a", 1), game("a", 2), 1), "there");
  assert.equal(chooseGame(game("a", 3), game("a", 2), 1), "here");
  assert.equal(chooseGame(game("a", 1), game("a", 1, { seconds: 9 }), 1), "there");
  assert.equal(chooseGame(game("a", 1, { seconds: 9 }), game("a", 1), 1), "here");
  // Another puzzle was begun on one side only.
  assert.equal(chooseGame(game("a", 1), game("b", 2), 1), "there");
  assert.equal(chooseGame(game("b", 2), game("a", 1), 1), "here");
  // On both sides, or never compared before.
  assert.equal(chooseGame(game("b", 2), game("c", 3), 1), "ask");
  assert.equal(chooseGame(game("b", 2), game("c", 3), undefined), "ask");
  assert.equal(chooseGame(game("b", 9, { isUnfinished: false }), game("c", 3), undefined), "there");
  assert.equal(chooseGame(game("b", 2), game("c", 3, { isUnfinished: false }), undefined), "here");
  // The same clues on another day are another game.
  assert.equal(chooseGame(game("a", 2, { date: "x" }), game("a", 3, { date: "y" }), undefined), "ask");
});

test("saves are compared whatever the order of their keys", () => {
  assert.ok(isSame({ a: 1, b: [1, { c: null }] }, { b: [1, { c: null }], a: 1 }));
  assert.ok(!isSame({ a: 1 }, { a: 1, b: 2 }));
  assert.ok(!isSame({ a: 1, b: undefined }, { a: 1, c: 2 }));
  assert.ok(!isSame([1, 2], [2, 1]));
  assert.ok(!isSame([], {}));
  assert.ok(!isSame(null, {}));
});

test("days in a row continue across devices", () => {
  const daily = (...days) => {
    const stats = noStats();
    for (const day of days) addWin(stats, { category: "daily", hinted: true, date: `2028-03-${day}` });
    return stats;
  };
  const streak = (one, other) => {
    const { streak } = mergeStats(one, other);
    assert.deepEqual(mergeStats(other, one).streak, streak);
    return [streak.last.slice(-2), streak.length, streak.longest];
  };
  assert.deepEqual(streak(daily("01", "02"), daily("03")), ["03", 3, 3]);
  assert.deepEqual(streak(daily("01", "02", "03"), daily("02", "03", "04")), ["04", 4, 4]);
  assert.deepEqual(streak(daily("01"), daily("03")), ["03", 1, 1]);
  assert.deepEqual(streak(daily("01", "02", "03", "04"), daily("03")), ["04", 4, 4]);
  assert.deepEqual(streak(daily("01", "02"), noStats()), ["02", 2, 2]);
  const damaged = daily("02");
  damaged.streak.length = 1e15;
  assert.equal(streak(damaged, daily("03"))[0], "03");
});
