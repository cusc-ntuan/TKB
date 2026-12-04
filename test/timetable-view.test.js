import assert from "node:assert/strict";
import test from "node:test";
import { renderTimetableView, subjectTheme } from "../public/js/timetable-view.js";

const lessons = [
  { thu: "Thứ 2", buoi: "Sáng", tiet: "1", mon_hoc: "Toán", giao_vien: "GV A", lop: "10A" },
  { thu: "Thứ 2", buoi: "Chiều", tiet: "1", mon_hoc: "Ngữ văn", giao_vien: "GV B", lop: "10A" },
  {
    thu: "Thứ 2", buoi: "Tối", tiet: "2", mon_hoc: "Tiếng Anh", giao_vien: "GV C", lop: "10A",
    gio_bat_dau: "18:00", gio_ket_thuc: "19:00",
  },
  {
    thu: "Thứ 2", buoi: "Tối", tiet: "8", mon_hoc: "Vật lý", giao_vien: "GV D", lop: "10A",
    gio_bat_dau: "19:15", gio_ket_thuc: "20:15",
  },
];

test("weekly timetable groups evening lessons and inserts the lunch break", () => {
  const timetable = renderTimetableView(lessons, { view: "week", mode: "ho_va_ten" });

  assert.match(timetable, /class="midday-break"/);
  assert.match(timetable, /data-session="Tối" data-period=""/);
  assert.match(timetable, /18:00 - 19:00/);
  assert.match(timetable, /19:15 - 20:15/);
  assert.equal((timetable.match(/<strong>Buổi tối<\/strong>/g) || []).length, 1);
});

test("weekly timetable marks the current day column without marking other days", () => {
  const timetable = renderTimetableView([
    ...lessons,
    { thu: "Thứ 3", buoi: "Sáng", tiet: "1", mon_hoc: "Hóa học" },
  ], {
    view: "week",
    today: "Thứ 2",
  });

  assert.match(timetable, /data-day-header="Thứ 2" data-current-day="true"/);
  assert.match(timetable, /data-day="Thứ 2"[^>]*data-current-day="true"/);
  assert.match(timetable, /data-day-header="Thứ 3" data-current-day="false"/);
  assert.match(timetable, /data-day="Thứ 3"[^>]*data-current-day="false"/);
});

test("weekly timetable treats Sunday aliases as the same current day", () => {
  const timetable = renderTimetableView([
    { thu: "Chủ nhật", buoi: "Sáng", tiet: "1", mon_hoc: "Toán" },
    { thu: "Thứ 2", buoi: "Sáng", tiet: "1", mon_hoc: "Ngữ văn" },
  ], {
    view: "week",
    today: "CN",
  });

  assert.match(timetable, /data-day-header="Chủ nhật" data-current-day="true"/);
  assert.match(timetable, /data-day-header="Thứ 2" data-current-day="false"/);
});

test("day timetable presents morning, lunch, afternoon, and evening in order", () => {
  const timetable = renderTimetableView(lessons, {
    view: "day",
    day: "Thứ 2",
    mode: "parent",
  });
  const morning = timetable.indexOf("Buổi Sáng");
  const lunch = timetable.indexOf("Nghỉ trưa");
  const afternoon = timetable.indexOf("Buổi Chiều");
  const evening = timetable.indexOf("Buổi Tối");

  assert.ok(morning >= 0 && morning < lunch);
  assert.ok(lunch < afternoon && afternoon < evening);
  assert.doesNotMatch(timetable, /draggable=/);
  assert.doesNotMatch(timetable, /data-drop-target/);
});

test("CN day view includes lessons stored as either Sunday name", () => {
  const timetable = renderTimetableView([
    { thu: "CN", buoi: "Sáng", tiet: "1", mon_hoc: "Toán", lop: "10A" },
    { thu: "Chủ nhật", buoi: "Sáng", tiet: "2", mon_hoc: "Ngữ văn", lop: "10A" },
  ], {
    view: "day",
    day: "CN",
    mode: "parent",
  });

  assert.match(timetable, /Toán/);
  assert.match(timetable, /Ngữ văn/);
});

test("subject themes use the requested pastel color categories", () => {
  assert.deepEqual(subjectTheme("Toán"), { color: "#2563EB", soft: "#EFF6FF" });
  assert.deepEqual(subjectTheme("Ngữ văn"), { color: "#E76F51", soft: "#FFF4EF" });
  assert.deepEqual(subjectTheme("Tiếng Anh"), { color: "#7C3AED", soft: "#F5F3FF" });
  assert.deepEqual(subjectTheme("Vật lý"), { color: "#0F766E", soft: "#ECFDF5" });
});
