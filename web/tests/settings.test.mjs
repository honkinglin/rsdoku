import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSettings } from "../src/settings.ts";

test("settings survive being saved, and damage", () => {
  const defaults = { mistakes: false, digitFirst: false, clock: true };
  for (const text of [null, "", "{", "null", "3", '{"clock":"no","other":true}']) {
    assert.deepEqual(parseSettings(text), defaults);
  }
  const chosen = { mistakes: true, digitFirst: true, clock: false };
  assert.deepEqual(parseSettings(JSON.stringify(chosen)), chosen);
  assert.deepEqual(parseSettings('{"mistakes":true}'), { ...defaults, mistakes: true });
});
