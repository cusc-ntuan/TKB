import assert from "node:assert/strict";
import test from "node:test";
import { buildAfternoonCalendar } from "../public/js/calendar-export.js";

test("exports one-off afternoon events in the current week with a 30-minute alarm", () => {
  const calendar = buildAfternoonCalendar([
    { thu: "Thứ 4", buoi: "Chiều", tiet: "1", mon_hoc: "Toán", lop: "10A", giao_vien: "GV A" },
    { thu: "Thứ 4", buoi: "Chiều", tiet: "3", mon_hoc: "Lý", lop: "10A" },
    { thu: "Thứ 4", buoi: "Sáng", tiet: "1", mon_hoc: "Văn", lop: "10A" },
  ], {
    effectiveDate: "2026-10-19",
    now: new Date("2026-12-01T10:00:00"),
    entityLabel: "10A",
  });

  assert.match(calendar, /DTSTART:20261202T055000Z/);
  assert.match(calendar, /DTEND:20261202T081500Z/);
  assert.doesNotMatch(calendar, /RRULE/);
  assert.match(calendar, /TRIGGER:-PT30M/);
  assert.match(calendar, /Tiết 1: Toán \(GV: GV A\)\\nTiết 3: Lý/);
  assert.equal((calendar.match(/BEGIN:VEVENT/g) || []).length, 1);
});

test("exports no event for schedules without afternoon lessons", () => {
  const calendar = buildAfternoonCalendar([
    { thu: "Thứ 2", buoi: "Sáng", tiet: "1", mon_hoc: "Toán", lop: "10A" },
  ], { now: new Date("2026-12-01T10:00:00") });

  assert.equal(calendar, "");
});

test("exports only future events in the current week", () => {
  const calendar = buildAfternoonCalendar([
    { thu: "Thứ 3", buoi: "Chiều", tiet: "1", mon_hoc: "Toán", lop: "10A" },
    { thu: "Thứ 5", buoi: "Chiều", tiet: "1", mon_hoc: "Lý", lop: "10A" },
    { thu: "Thứ 2", buoi: "Chiều", tiet: "1", mon_hoc: "Văn", lop: "10A" },
  ], {
    effectiveDate: "2026-10-19",
    now: new Date("2026-12-01T14:00:00"),
  });

  assert.match(calendar, /DTSTART:20261203T055000Z/);
  assert.doesNotMatch(calendar, /20261208/);
  assert.equal((calendar.match(/BEGIN:VEVENT/g) || []).length, 1);
});

test("uses a supplied lesson time and escapes text for iCalendar", () => {
  const calendar = buildAfternoonCalendar([
    {
      thu: "CN",
      buoi: "Chiều",
      tiet: "1",
      mon_hoc: "Toán, Lý; Hóa\\Sinh",
      lop: "10A",
      gio_bat_dau: "13:00",
      gio_ket_thuc: "14:00",
    },
  ], {
    effectiveDate: "2026-10-19",
    now: new Date("2026-12-01T10:00:00"),
  });

  assert.match(calendar, /DTSTART:20261206T060000Z/);
  assert.match(calendar, /DTEND:20261206T070000Z/);
  assert.match(calendar, /SUMMARY:Đi học buổi chiều - 10A/);
  assert.doesNotMatch(calendar, /RRULE|BYDAY/);
  assert.match(calendar, /Toán\\, Lý\\; Hóa\\\\Sinh/);
});
