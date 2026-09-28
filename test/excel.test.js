const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const XLSX = require("xlsx");
const { parseExcelBuffer } = require("../src/lib/excel");

test("parses the bundled workbook data sheet", () => {
  const rows = parseExcelBuffer(fs.readFileSync("data/TKB.xlsx"));

  assert.equal(rows.length, 27184);
  assert.deepEqual(rows[0], {
    ho_va_ten: "Đặng Như An An",
    lop: "10A",
    thu: "Thứ 2",
    buoi: "Sáng",
    tiet: "Tiết 1",
    mon_hoc: "SHĐT",
    phong_hoc: "10A",
    giao_vien: "Uyên.NTT",
    loai_tiet: "Chính khóa",
    ghi_chu: "",
  });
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

  assert.equal(rows[1].ho_va_ten, "Đặng Như An An");
  assert.equal(rows[1].mon_hoc, "GDĐP");
});

test("adds missing QPAN lessons from the class matrix to every student", () => {
  const rows = parseExcelBuffer(fs.readFileSync("data/TKB.xlsx"));
  const studentsInClass = new Set(rows.filter((row) => row.lop === "10A").map((row) => row.ho_va_ten));
  const qpanLessons = rows.filter((row) =>
    row.lop === "10A" && row.thu === "Thứ 4" && row.buoi === "Sáng" &&
    row.tiet === "Tiết 5" && row.mon_hoc === "QPAN" && row.giao_vien === "Sáu.TV"
  );

  assert.equal(qpanLessons.length, studentsInClass.size);
  assert.ok(qpanLessons.every((row) => row.phong_hoc === "10A" && row.loai_tiet === "Chính khóa"));
});
