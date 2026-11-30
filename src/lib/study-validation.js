const DAYS = new Set(["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật", "CN"]);
const SESSIONS = new Set(["Sáng", "Chiều", "Tối"]);

function text(value, label, maxLength, required = false) {
  if (value == null && !required) return "";
  if (typeof value !== "string") throw new Error(`${label} không hợp lệ.`);
  const normalized = value.trim();
  if (required && !normalized) throw new Error(`${label} là bắt buộc.`);
  if (normalized.length > maxLength) throw new Error(`${label} không được vượt quá ${maxLength} ký tự.`);
  return normalized;
}

function validDate(value) {
  return typeof value === "string"
    && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

function parseManualLesson(value) {
  if (!value || typeof value !== "object") throw new Error("Dòng thời khóa biểu không hợp lệ.");
  const thu = text(value.thu, "Thứ", 20, true);
  const buoi = text(value.buoi, "Buổi", 10, true);
  const tiet = buoi === "Tối" ? "1" : text(value.tiet, "Tiết", 2, true);
  const loaiTiet = text(value.loai_tiet, "Loại tiết", 30, true);
  const gioBatDau = text(value.gio_bat_dau, "Giờ bắt đầu", 5);
  const gioKetThuc = text(value.gio_ket_thuc, "Giờ kết thúc", 5);
  if (!DAYS.has(thu)) throw new Error("Thứ không hợp lệ.");
  if (!SESSIONS.has(buoi)) throw new Error("Buổi học không hợp lệ.");
  if (buoi !== "Tối" && !/^(?:[1-9]|1[0-2])$/.test(tiet)) {
    throw new Error("Tiết học phải từ 1 đến 12.");
  }
  if (!["Chính khóa", "Học thêm"].includes(loaiTiet)) throw new Error("Loại tiết không hợp lệ.");
  if (buoi === "Tối" && (!gioBatDau || !gioKetThuc)) {
    throw new Error("Vui lòng nhập giờ bắt đầu và giờ kết thúc cho buổi tối.");
  }
  if (buoi !== "Tối" && (gioBatDau || gioKetThuc)) {
    throw new Error("Chỉ nhập khung giờ riêng cho buổi tối.");
  }
  if (gioBatDau && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(gioBatDau)) {
    throw new Error("Giờ bắt đầu không hợp lệ.");
  }
  if (gioKetThuc && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(gioKetThuc)) {
    throw new Error("Giờ kết thúc không hợp lệ.");
  }
  if (gioBatDau && gioKetThuc && gioBatDau >= gioKetThuc) {
    throw new Error("Giờ kết thúc phải sau giờ bắt đầu.");
  }
  return {
    thu, buoi, tiet,
    mon_hoc: text(value.mon_hoc, "Môn học", 100, true),
    giao_vien: text(value.giao_vien, "Giáo viên", 120),
    phong_hoc: text(value.phong_hoc, "Phòng học", 80),
    loai_tiet: loaiTiet,
    ghi_chu: text(value.ghi_chu, "Ghi chú", 300),
    gio_bat_dau: gioBatDau,
    gio_ket_thuc: gioKetThuc,
  };
}

export { DAYS, SESSIONS, text, validDate, parseManualLesson };
