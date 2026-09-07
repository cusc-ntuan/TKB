const assert = require("node:assert/strict");
const test = require("node:test");
const { filters, listLessons, stats } = require("../db");

test("initializes the database from bundled data", () => {
  const summary = stats();

  assert.ok(summary.total > 0);
  assert.ok(summary.ho_va_ten > 0);
});

test("filters lessons by student name", () => {
  const lessons = listLessons({ ho_va_ten: "Đặng Như An An" });

  assert.ok(lessons.length > 0);
  assert.ok(lessons.every((lesson) => lesson.ho_va_ten.includes("Đặng Như An An")));
});

test("returns filter values for the frontend", () => {
  const availableFilters = filters();

  assert.ok(availableFilters.ho_va_ten.length > 0);
  assert.ok(availableFilters.buoi.includes("Sáng"));
});
