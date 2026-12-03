const DAYS = [
  { names: ["Thứ 2"], index: 1 },
  { names: ["Thứ 3"], index: 2 },
  { names: ["Thứ 4"], index: 3 },
  { names: ["Thứ 5"], index: 4 },
  { names: ["Thứ 6"], index: 5 },
  { names: ["Thứ 7"], index: 6 },
  { names: ["CN", "Chủ nhật"], index: 0 },
];

const AFTERNOON_PERIODS = {
  1: ["12:50", "13:35"],
  2: ["13:40", "14:25"],
  3: ["14:30", "15:15"],
  4: ["15:25", "16:10"],
  5: ["16:15", "17:00"],
};
const textEncoder = new TextEncoder();

function periodNumber(value) {
  const number = Number.parseInt(String(value || "").replace(/[^\d]/g, ""), 10);
  return Number.isNaN(number) ? 99 : number;
}

function validTime(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || ""));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function lessonTime(lesson, key, fallback) {
  const value = String(lesson[key] || "").slice(0, 5);
  return validTime(value) === null ? fallback : value;
}

function normalizeDate(value, fallback) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return fallback;
  const date = new Date(`${value}T00:00:00Z`);
  return date.toISOString().slice(0, 10) === value ? value : fallback;
}

function addDays(value, days) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function mondayOfWeek(value) {
  const date = new Date(`${value}T00:00:00Z`);
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  return addDays(value, -mondayOffset);
}

function weekdayInWeek(weekStart, weekdayIndex) {
  return addDays(weekStart, (weekdayIndex + 6) % 7);
}

function utcDateTime(date, time) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour - 7, minute))
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function escapeText(value) {
  return String(value || "")
    .replaceAll("\\", "\\\\")
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .replaceAll("\n", "\\n")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,");
}

function foldLine(line) {
  const parts = [];
  let current = "";
  let byteLength = 0;
  for (const character of line) {
    const characterBytes = textEncoder.encode(character).length;
    if (byteLength + characterBytes > 75) {
      parts.push(current);
      current = " ";
      byteLength = 1;
    }
    current += character;
    byteLength += characterBytes;
  }
  parts.push(current);
  return parts.join("\r\n");
}

function stableHash(value) {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function eventForGroup(group, weekStart, weekEnd, earliestDate, nowDate, nowTime, dtstamp) {
  const day = DAYS.find((item) => item.names.includes(group.day));
  if (!day) return null;

  const lessons = group.lessons
    .map((lesson) => {
      const period = periodNumber(lesson.tiet);
      const defaults = AFTERNOON_PERIODS[period];
      if (!defaults) return null;
      return {
        lesson,
        period,
        start: lessonTime(lesson, "gio_bat_dau", defaults[0]),
        end: lessonTime(lesson, "gio_ket_thuc", defaults[1]),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.period - b.period || a.start.localeCompare(b.start));
  if (!lessons.length) return null;

  const start = lessons[0].start;
  const date = weekdayInWeek(weekStart, day.index);
  if (date < earliestDate || date > weekEnd || (date === nowDate && start <= nowTime)) return null;
  const end = lessons.reduce((latest, item) => item.end > latest ? item.end : latest, lessons[0].end);
  const description = lessons.map(({ lesson, period }) => {
    const details = [
      lesson.giao_vien ? `GV: ${lesson.giao_vien}` : "",
      lesson.phong_hoc ? `Phòng: ${lesson.phong_hoc}` : "",
    ].filter(Boolean);
    return `Tiết ${period}: ${lesson.mon_hoc || "Chưa có tên môn"}${details.length ? ` (${details.join(", ")})` : ""}`;
  }).join("\n");
  const title = `Đi học buổi chiều${group.className ? ` - ${group.className}` : ""}`;
  const uid = `tkb-${stableHash(`${group.day}|${group.className}|${date}`)}@xemtkb.io.vn`;
  const lines = [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART:${utcDateTime(date, start)}`,
    `DTEND:${utcDateTime(date, end)}`,
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText(description)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Chuẩn bị đi học buổi chiều",
    "TRIGGER:-PT45M",
    "END:VALARM",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Chuẩn bị đi học buổi chiều",
    "TRIGGER:-PT30M",
    "END:VALARM",
    "END:VEVENT",
  ];
  return lines;
}

function buildAfternoonCalendar(lessons, {
  effectiveDate = "",
  now = new Date(),
  timeZone = "",
  entityLabel = "",
} = {}) {
  const zonedParts = timeZone
    ? Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now).map(({ type, value }) => [type, value]))
    : null;
  const nowDate = zonedParts
    ? `${zonedParts.year}-${zonedParts.month}-${zonedParts.day}`
    : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const nowTime = zonedParts
    ? `${zonedParts.hour}:${zonedParts.minute}`
    : `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const dtstamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const anchor = normalizeDate(effectiveDate, nowDate);
  const weekStart = mondayOfWeek(nowDate);
  const weekEnd = addDays(weekStart, 6);
  const earliestDate = anchor > nowDate ? anchor : nowDate;
  const groups = new Map();
  for (const lesson of lessons || []) {
    if (lesson.buoi !== "Chiều") continue;
    const day = DAYS.find((item) => item.names.includes(lesson.thu));
    if (!day) continue;
    const className = lesson.lop || entityLabel;
    const key = `${day.names[0]}|${className}`;
    if (!groups.has(key)) groups.set(key, { day: lesson.thu, className, lessons: [] });
    groups.get(key).lessons.push(lesson);
  }

  const events = [...groups.values()]
    .map((group) => eventForGroup(group, weekStart, weekEnd, earliestDate, nowDate, nowTime, dtstamp))
    .filter(Boolean)
    .flat();
  if (!events.length) return "";

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//xemtkb.io.vn//Thoi khoa bieu//VI",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...events,
    "END:VCALENDAR",
  ].map(foldLine).join("\r\n") + "\r\n";
}

export { buildAfternoonCalendar };
