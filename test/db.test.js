import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import test from "node:test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const testDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tkb-db-test-"));
process.env.NODE_ENV = "test";
process.env.TURSO_DATABASE_URL = pathToFileURL(path.join(testDataDir, "timetable.db")).href;
process.env.TURSO_AUTH_TOKEN = "";

const {
  addManualLessons,
  addManualStudent,
  dataStatus,
  filters,
  listLessons,
  replaceAll,
  stats,
} = await import("../src/lib/db.js");

const fixtureLessons = [
  {
    ho_va_ten: "Nguyễn An",
    lop: "10A",
    thu: "Thứ 2",
    buoi: "Sáng",
    tiet: "1",
    mon_hoc: "Toán",
    phong_hoc: "",
    giao_vien: "GV Toán",
    loai_tiet: "Chính khóa",
    ghi_chu: "",
  },
  {
    ho_va_ten: "Trần Bình",
    lop: "11A",
    thu: "Thứ 3",
    buoi: "Chiều",
    tiet: "2",
    mon_hoc: "Ngữ văn",
    phong_hoc: "",
    giao_vien: "GV Văn",
    loai_tiet: "Chính khóa",
    ghi_chu: "",
  },
];

test.after(() => {
  fs.rmSync(testDataDir, { recursive: true, force: true });
});

test("initializes without a bundled workbook and accepts local timetable rows", async () => {
  const emptySummary = await stats();
  assert.deepEqual(emptySummary, { total: 0, lop: 0, giao_vien: 0, ho_va_ten: 0 });

  await replaceAll(fixtureLessons);
  const summary = await stats();

  assert.equal(summary.total, fixtureLessons.length);
  assert.equal(summary.lop, 2);
  assert.equal(summary.giao_vien, 2);
});

test("filters lessons by class", async () => {
  const lessons = await listLessons({ lop: "10A" });

  assert.ok(lessons.length > 0);
  assert.ok(lessons.every((lesson) => lesson.lop === "10A"));
});

test("filters lessons by selected weekday", async () => {
  const day = (await filters()).thu[0];
  const lessons = await listLessons({ thu: day });

  assert.ok(lessons.length > 0);
  assert.ok(lessons.every((lesson) => lesson.thu === day));
});

test("CN filter returns lessons stored as either Sunday name", async () => {
  const student = await addManualStudent({
    ho_va_ten: "Học sinh Chủ nhật",
    lop: "12A",
  });
  await addManualLessons(student.id, ["CN", "Chủ nhật"].map((thu) => ({
    thu, buoi: "Sáng", tiet: "1", mon_hoc: "Toán",
    phong_hoc: "", giao_vien: "", loai_tiet: "Học thêm", ghi_chu: "",
  })));

  const lessons = await listLessons({ ho_va_ten: student.ho_va_ten, thu: "CN" });

  assert.deepEqual(new Set(lessons.map((lesson) => lesson.thu)), new Set(["CN", "Chủ nhật"]));
});

test("filters lessons by student name", async () => {
  const studentName = (await filters()).ho_va_ten[0];
  const lessons = studentName ? await listLessons({ ho_va_ten: studentName }) : [];

  if (!studentName) {
    assert.equal((await stats()).ho_va_ten, 0);
    assert.deepEqual(lessons, []);
    return;
  }
  assert.ok(lessons.length > 0);
  assert.ok(lessons.every((lesson) => lesson.ho_va_ten === studentName));
});

test("returns filter values for the frontend", async () => {
  const availableFilters = await filters();

  assert.ok(availableFilters.lop.length > 0);
  assert.ok(availableFilters.giao_vien.length > 0);
  assert.ok(Array.isArray(availableFilters.ho_va_ten));
  assert.ok(availableFilters.buoi.includes("Sáng"));
});

test("records import dates and preserves timetable data after an empty import", async () => {
  const lesson = (await listLessons({ lop: "10A" }))[0];
  assert.ok(lesson);
  const startedAt = Date.now();
  const effectiveDate = "2026-10-19";

  await replaceAll([lesson], effectiveDate);

  const status = await dataStatus();
  const totalBeforeEmptyImport = (await stats()).total;
  assert.ok(new Date(status.updatedAt).getTime() >= startedAt);
  assert.equal(status.effectiveDate, effectiveDate);
  await assert.rejects(
    replaceAll([]),
    /không có dòng thời khóa biểu hợp lệ/
  );
  assert.equal((await stats()).total, totalBeforeEmptyImport);
});

test("keeps manually added student lessons alongside imported lessons", async () => {
  const student = await addManualStudent({
    ho_va_ten: "Học sinh thủ công",
    lop: "11A",
  });
  assert.ok((await filters()).ho_va_ten.includes("Học sinh thủ công"));
  await addManualLessons(student.id, [
    {
      thu: "Thứ 2", buoi: "Sáng", tiet: "1", mon_hoc: "Toán",
      phong_hoc: "", giao_vien: "", loai_tiet: "Chính khóa", ghi_chu: "",
    },
    {
      thu: "Thứ 4", buoi: "Tối", tiet: "3", mon_hoc: "Vật lý",
      phong_hoc: "P.2", giao_vien: "GV A", loai_tiet: "Học thêm", ghi_chu: "",
      gio_bat_dau: "18:00", gio_ket_thuc: "19:30",
    },
  ]);
  const manualLessons = await listLessons({ ho_va_ten: "Học sinh thủ công" });
  assert.equal(manualLessons.length, 2);
  assert.ok(manualLessons.some((lesson) => lesson.loai_tiet === "Học thêm"));
  const eveningLesson = manualLessons.find((lesson) => lesson.buoi === "Tối");
  assert.equal(eveningLesson.gio_bat_dau, "18:00");
  assert.equal(eveningLesson.gio_ket_thuc, "19:30");
  assert.ok((await filters()).ho_va_ten.includes("Học sinh thủ công"));

  await replaceAll([manualLessons[0]]);
  const lessonsAfterImport = await listLessons({ ho_va_ten: "Học sinh thủ công" });
  assert.equal(lessonsAfterImport.length, 3);
  assert.equal(lessonsAfterImport.filter((lesson) => lesson.id < 0).length, 2);
});
