import assert from "node:assert/strict";
import { test } from "node:test";
import { SKILLS, techniquesOf } from "../src/lesson-names.ts";
import { masteries, nextToLearn } from "../src/mastery.ts";
import { parseRecords } from "../src/records.ts";
import { Technique } from "../wasm/rsdoku_wasm.js";

const setOf = (...names) => names.reduce((set, name) => set | (1 << Technique[name]), 0);
const game = (used, told) => ({ at: 1, category: "hard", used: setOf(...used), ...(told && { told: setOf(...told) }) });
const stateOf = (records, name) => masteries(records).find(({ skill }) => skill === name);

test("lessons cover every technique once", () => {
  const all = SKILLS.flatMap((skill) => techniquesOf(skill));
  const numbers = Object.values(Technique).filter((value) => typeof value === "number");
  assert.deepEqual(all.sort((a, b) => a - b), numbers);
  assert.deepEqual(techniquesOf("NakedPair"), [Technique.NakedPair, Technique.NakedTriple]);
});

test("three games in a row without an explanation count as knowing", () => {
  const alone = game(["XWing", "HiddenSingle"]);
  const told = game(["XWing", "HiddenSingle"], ["XWing"]);
  assert.equal(stateOf([], "XWing").state, "unseen");
  assert.equal(stateOf([alone, alone], "XWing").state, "learning");
  assert.equal(stateOf([alone, alone, alone], "XWing").state, "known");
  assert.deepEqual(stateOf([alone, alone, told], "XWing"), { skill: "XWing", recent: [true, true, false], state: "told" });
  assert.equal(stateOf([told, alone, alone, alone], "XWing").state, "known");
  // Only the technique that was explained is in doubt.
  assert.equal(stateOf([told, told, told], "HiddenSingle").state, "known");
  // Games that do not take it, and older records, say nothing.
  assert.equal(stateOf([told, game(["Swordfish"]), { at: 1, category: "hard" }], "XWing").recent.length, 1);
  assert.equal(stateOf([game(["NakedTriple"], ["NakedTriple"])], "NakedPair").state, "told");
});

test("what took an explanation comes before what is new", () => {
  assert.equal(nextToLearn(masteries([])).skill, "HiddenSingle");
  const easy = game(["HiddenSingle"]);
  assert.equal(nextToLearn(masteries([easy])).skill, "NakedSingle");
  const hard = game(["HiddenSingle", "XyWing", "XWing"], ["XyWing", "XWing"]);
  assert.equal(nextToLearn(masteries([easy, hard])).skill, "XWing");
  const all = game(SKILLS);
  assert.equal(nextToLearn(masteries([all])), undefined);
});

test("only sets of known techniques are read from records", () => {
  const good = { at: 1, category: "easy", used: 32767, told: 1 };
  assert.deepEqual(parseRecords(JSON.stringify([good])), [good]);
  for (const bad of [0, -1, 32768, 1.5, "1", null]) {
    assert.deepEqual(parseRecords(JSON.stringify([{ at: 1, category: "easy", used: bad, told: bad }])), [{ at: 1, category: "easy" }]);
  }
});
