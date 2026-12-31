import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, addMonths, isDate, monthDays } from "../src/dates.ts";

test("dates that exist", () => {
  for (const date of ["2026-01-01", "2028-02-29"]) assert.ok(isDate(date), date);
  for (const date of ["2027-02-29", "2026-13-01", "2026-1-1", "", undefined, 5]) assert.ok(!isDate(date), String(date));
});

test("days and months go past the end of a year", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-03-01", -1), "2028-02-29");
  assert.equal(addDays("", 1), "");
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2027-01", -1), "2026-12");
});

test("months start on the right day of the week", () => {
  // December 1, 2026 is a Tuesday.
  assert.equal(monthDays("2026-12", 1).blanks, 1);
  assert.equal(monthDays("2026-12", 0).blanks, 2);
  // February 1, 2026 is a Sunday.
  assert.equal(monthDays("2026-02", 1).blanks, 6);
  assert.equal(monthDays("2026-02", 0).blanks, 0);
  assert.equal(monthDays("2026-02", 0).days.length, 28);
  assert.equal(monthDays("2028-02", 0).days.at(-1), "2028-02-29");
});
