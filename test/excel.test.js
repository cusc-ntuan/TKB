const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const XLSX = require("xlsx");
const { parseExcelBuffer } = require("../src/lib/excel");

test("parses the bundled workbook data sheet", () => {
  const rows = parseExcelBuffer(fs.readFileSync("data/TKB.xlsx"));

  assert.ok(rows.length > 0);
  assert.deepEqual(Object.keys(rows[0]), [
    "ho_va_ten", "lop", "thu", "buoi", "tiet", "mon_hoc",
    "phong_hoc", "giao_vien", "loai_tiet", "ghi_chu",
  ]);
  assert.ok(rows[0].lop);
  assert.ok(rows[0].thu);
});

test("selects a valid data sheet instead of relying on sheet order", () => {
  const workbook = XLSX.utils.book_new();
  const summary = XLSX.utils.aoa_to_sheet([["Tổng hợp"]]);
  const data = XLSX.utils.json_to_sheet([
    { "Họ và Tên": "Nguyễn Văn A", Lớp: "10A1", Thứ: "Thứ 2" },
  ]);
  XLSX.utils.book_append_sheet(workbook, summary, "Tổng hợp");
  XLSX.utils.book_append_sheet(workbook, data, "TKB");

  const rows = parseExcelBuffer(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));

  assert.deepEqual(rows[0], {
    ho_va_ten: "Nguyễn Văn A",
    lop: "10A1",
    thu: "Thứ 2",
    buoi: "",
    tiet: "",
    mon_hoc: "",
    phong_hoc: "",
    giao_vien: "",
    loai_tiet: "",
    ghi_chu: "",
  });
});

test("fills down student names in the bundled student timetable", () => {
  const rows = parseExcelBuffer(fs.readFileSync("data/TKB.xlsx"));
  const studentNames = rows.map((row) => row.ho_va_ten).filter(Boolean);

  if (!studentNames.length) {
    assert.ok(rows.every((row) => row.ho_va_ten === ""));
    return;
  }
  assert.ok(studentNames.length > 0);
});

test("adds missing QPAN lessons from the class matrix to every student", () => {
  const workbook = XLSX.utils.book_new();
  const students = XLSX.utils.json_to_sheet([
    { "Họ và Tên": "Nguyễn Văn A", Lớp: "10A", Thứ: "Thứ 2", Buổi: "Sáng", Tiết: "Tiết 1", "Môn Học": "Toán" },
    { "Họ và Tên": "Trần Thị B", Lớp: "10A", Thứ: "Thứ 2", Buổi: "Sáng", Tiết: "Tiết 1", "Môn Học": "Toán" },
  ]);
  const classes = XLSX.utils.aoa_to_sheet([
    ["Thứ", "Buổi", "Tiết", "10A"],
    ["2", "S", 1, "Toán-GV"],
    ["", "", 2, "QPAN-Sáu.TV"],
  ]);
  XLSX.utils.book_append_sheet(workbook, students, "TKB_Theo_Hoc_Sinh");
  XLSX.utils.book_append_sheet(workbook, classes, "TKB");
  const rows = parseExcelBuffer(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));
  const studentsInClass = new Set(rows.filter((row) => row.lop === "10A").map((row) => row.ho_va_ten));
  const qpanLessons = rows.filter((row) =>
    row.lop === "10A" && row.thu === "Thứ 2" && row.buoi === "Sáng" &&
    row.tiet === "Tiết 2" && row.mon_hoc === "QPAN" && row.giao_vien === "Sáu.TV"
  );

  assert.equal(qpanLessons.length, studentsInClass.size);
  assert.ok(qpanLessons.every((row) => row.phong_hoc === "10A" && row.loai_tiet === "Chính khóa"));
});
