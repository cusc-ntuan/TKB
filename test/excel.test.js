const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const XLSX = require("xlsx");
const { parseExcelBuffer } = require("../src/lib/excel");

test("parses the bundled workbook data sheet", () => {
  const rows = parseExcelBuffer(fs.readFileSync("data/TKB.xlsx"));

  assert.equal(rows.length, 1248);
  assert.deepEqual(rows[0], {
    ho_va_ten: "",
    lop: "10A",
    thu: "Thứ 2",
    buoi: "Sáng",
    tiet: "1",
    mon_hoc: "SHĐT",
    phong_hoc: "",
    giao_vien: "Uyên.NTT",
    loai_tiet: "",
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
