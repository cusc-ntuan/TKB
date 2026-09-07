const fs = require("fs");
const path = require("path");
const XLSX = require("xlsx");
const { parseExcelBuffer } = require("../excel");
const { replaceAll } = require("../db");

const days = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6"];
const classes = [
  { lop: "10A1", gv: "Nguyễn Thị Hoa", room: "P101" },
  { lop: "10A2", gv: "Trần Văn Minh", room: "P102" },
  { lop: "11A1", gv: "Lê Thị Lan", room: "P201" },
  { lop: "12A1", gv: "Phạm Quốc Huy", room: "P301" },
];

const subjects = [
  { mon: "Toán", gv: "Nguyễn Văn An", loai: "Lý thuyết" },
  { mon: "Ngữ văn", gv: "Trần Thị Bích", loai: "Lý thuyết" },
  { mon: "Tiếng Anh", gv: "Lê Hoàng Nam", loai: "Lý thuyết" },
  { mon: "Vật lý", gv: "Phạm Thị Mai", loai: "Thực hành" },
  { mon: "Hóa học", gv: "Đỗ Quang Khải", loai: "Thực hành" },
  { mon: "Sinh học", gv: "Vũ Thanh Hà", loai: "Lý thuyết" },
  { mon: "Lịch sử", gv: "Ngô Thị Hương", loai: "Lý thuyết" },
  { mon: "Địa lý", gv: "Bùi Văn Đức", loai: "Lý thuyết" },
  { mon: "GDCD", gv: "Hoàng Thị Yến", loai: "Lý thuyết" },
  { mon: "Tin học", gv: "Cao Minh Tuấn", loai: "Thực hành" },
  { mon: "Thể dục", gv: "Lý Quốc Bảo", loai: "Thể chất" },
  { mon: "Công nghệ", gv: "Đặng Thị Nga", loai: "Thực hành" },
];

const students = {
  "10A1": ["Phạm Gia Bảo", "Nguyễn Minh Anh", "Trần Khánh Linh"],
  "10A2": ["Lê Đức Thành", "Võ Ngọc Hà"],
  "11A1": ["Đinh Quang Huy", "Mai Phương Thảo"],
  "12A1": ["Hoàng Nhật Nam", "Tống Thị My"],
};

const rows = [];
for (const cls of classes) {
  const names = students[cls.lop];
  days.forEach((thu, dayIndex) => {
    for (const buoi of ["Sáng", "Chiều"]) {
      const tietCount = buoi === "Sáng" ? 5 : 4;
      for (let tiet = 1; tiet <= tietCount; tiet++) {
        const subject = subjects[(dayIndex * 9 + tiet + (buoi === "Chiều" ? 4 : 0) + cls.lop.length) % subjects.length];
        const note = subject.loai === "Thực hành" ? "Mang dụng cụ thực hành" : "";
        for (const ten of names) {
          rows.push({
            "Họ và Tên": ten,
            Lớp: cls.lop,
            Thứ: thu,
            Buổi: buoi,
            Tiết: tiet,
            "Môn Học": subject.mon,
            "Phòng Học": subject.mon === "Thể dục" ? "Sân trường" : cls.room,
            "giáo viên": subject.gv,
            "Loại tiết": subject.loai,
            "Ghi chú": note,
          });
        }
      }
    }
  });
}

const sheet = XLSX.utils.json_to_sheet(rows);
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, sheet, "TKB");

const dataDir = path.join(__dirname, "..", "data");
fs.mkdirSync(dataDir, { recursive: true });
const excelPath = path.join(dataDir, "mau-thoi-khoa-bieu.xlsx");
XLSX.writeFile(workbook, excelPath);

const buffer = fs.readFileSync(excelPath);
const parsed = parseExcelBuffer(buffer);
replaceAll(parsed);

console.log(`Đã tạo ${excelPath}`);
console.log(`Đã nhập ${parsed.length} dòng vào SQLite.`);
