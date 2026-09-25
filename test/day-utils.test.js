const assert = require("node:assert/strict");
const test = require("node:test");
const { resolveDefaultDay } = require("../public/js/day-utils");

test("resolveDefaultDay keeps Sunday as a valid timetable day", () => {
  const sunday = new Date("2026-09-27T12:00:00");
  assert.equal(resolveDefaultDay(sunday), "CN");
});

test("resolveDefaultDay advances past 18:00 to the next day", () => {
  const evening = new Date("2026-09-25T19:00:00");
  assert.equal(resolveDefaultDay(evening), "Thứ 7");
});
