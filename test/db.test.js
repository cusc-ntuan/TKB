const assert = require("node:assert/strict");
const test = require("node:test");
const { filters, listLessons, stats } = require("../src/lib/db");

test("initializes the database from bundled data", () => {
  const summary = stats();

  assert.ok(summary.total > 0);
  assert.ok(summary.lop > 0);
  assert.ok(summary.giao_vien > 0);
});

test("filters lessons by class", () => {
  const lessons = listLessons({ lop: "10A" });

  assert.ok(lessons.length > 0);
  assert.ok(lessons.every((lesson) => lesson.lop === "10A"));
});

test("returns filter values for the frontend", () => {
  const availableFilters = filters();

  assert.ok(availableFilters.lop.length > 0);
  assert.ok(availableFilters.giao_vien.length > 0);
  assert.ok(availableFilters.buoi.includes("Sáng"));
});
