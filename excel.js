const XLSX = require("xlsx");

const FIELD_ALIASES = {
  ho_va_ten: ["ho va ten", "ho_va_ten", "hoten", "ho ten", "ten", "name", "student", "hoc sinh"],
  lop: ["lop", "lop hoc", "class", "classroom"],
  thu: ["thu", "thu trong tuan", "ngay", "day", "weekday"],
  buoi: ["buoi", "session", "ca"],
  tiet: ["tiet", "tiet hoc", "period", "tiet so"],
  mon_hoc: ["mon hoc", "mon", "subject", "hoc phan"],
  phong_hoc: ["phong hoc", "phong", "room", "phong so", "phong hoc lop"],
  giao_vien: ["giao vien", "gv", "teacher", "giang vien", "giao vien giang day"],
  loai_tiet: ["loai tiet", "loai", "type", "hinh thuc"],
  ghi_chu: ["ghi chu", "note", "notes", "ghichu"],
};

function normalizeHeader(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function mapHeaders(headers) {
  const mapping = {};
  for (const header of headers) {
    const norm = normalizeHeader(header);
    for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
      if (aliases.includes(norm) && mapping[field] === undefined) {
        mapping[field] = header;
      }
    }
  }
  return mapping;
}

function cell(row, header) {
  if (!header) return "";
  const value = row[header];
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function parseExcelBuffer(buffer) {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
  let rows;
  let mapping;
  for (const sheetName of workbook.SheetNames) {
    const candidateRows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "" });
    if (!candidateRows.length) continue;
    const candidateMapping = mapHeaders(Object.keys(candidateRows[0]));
    if (candidateMapping.ho_va_ten || candidateMapping.lop) {
      rows = candidateRows;
      mapping = candidateMapping;
      break;
    }
  }

  if (!rows) {
    if (!workbook.SheetNames.length) throw new Error("File Excel không có sheet nào.");
    throw new Error("Không tìm thấy cột Họ và Tên hoặc Lớp trong file Excel.");
  }

  let name = "";
  for (const row of rows) {
    if (cell(row, mapping.ho_va_ten) !== "") {
      name = cell(row, mapping.ho_va_ten).trim();
    }
    if (mapping.ho_va_ten) row[mapping.ho_va_ten] = name;
  }

  return rows.map((row) => ({
    ho_va_ten: cell(row, mapping.ho_va_ten),
    lop: cell(row, mapping.lop),
    thu: cell(row, mapping.thu),
    buoi: cell(row, mapping.buoi),
    tiet: cell(row, mapping.tiet),
    mon_hoc: cell(row, mapping.mon_hoc),
    phong_hoc: cell(row, mapping.phong_hoc),
    giao_vien: cell(row, mapping.giao_vien),
    loai_tiet: cell(row, mapping.loai_tiet),
    ghi_chu: cell(row, mapping.ghi_chu),
  }));
}

module.exports = { parseExcelBuffer };
