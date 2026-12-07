import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import test, { after, before } from "node:test";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildAfternoonCalendar } from "../src/lib/calendar-export.js";

const testDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tkb-calendar-test-"));
process.env.NODE_ENV = "test";
process.env.TURSO_DATABASE_URL = pathToFileURL(path.join(testDataDir, "calendar.db")).href;
process.env.TURSO_AUTH_TOKEN = "";
process.env.ADMIN_SESSION_SECRET = "calendar-test-secret-with-at-least-32-bytes";

const [{ default: app }, db] = await Promise.all([
  import("../src/server.js"),
  import("../src/lib/db.js"),
]);
const { createParentSessionToken } = await import("../src/lib/auth.js");
let server;
let baseUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  fs.rmSync(testDataDir, { recursive: true, force: true });
});

test("serves an inline iCalendar file with standard headers and CRLF lines", async (t) => {
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date("2026-12-01T10:00:00.000Z"),
  });
  await db.replaceAll([{
    ho_va_ten: "Nguyễn An",
    lop: "10A",
    thu: "Thứ 4",
    buoi: "Chiều",
    tiet: "1",
    mon_hoc: "Toán",
    phong_hoc: "P.1",
    giao_vien: "GV A",
    loai_tiet: "Chính khóa",
    ghi_chu: "",
  }], "2026-10-19");

  const user = await db.createParentUser("calendar.inline", "unused-test-hash");
  await db.createParentStudent(user.id, {
    ho_va_ten: "Nguyễn An",
    lop: "10A",
  });
  const cookie = `tkb_parent_session=${createParentSessionToken(user.id)}`;
  const response = await fetch(
    `${baseUrl}/api/calendar/afternoon.ics?mode=ho_va_ten&ho_va_ten=${encodeURIComponent("Nguyễn An")}`,
    { headers: { Cookie: cookie } }
  );
  const calendar = await response.text();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/calendar; charset=utf-8");
  assert.equal(
    response.headers.get("content-disposition"),
    'inline; filename="thoi-khoa-bieu-buoi-chieu.ics"'
  );
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.ok(calendar.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
  assert.ok(calendar.endsWith("END:VCALENDAR\r\n"));
  assert.doesNotMatch(calendar, /(?<!\r)\n/);
  for (const field of ["PRODID:", "BEGIN:VEVENT", "UID:", "DTSTAMP:", "DTSTART:", "DTEND:", "SUMMARY:", "END:VEVENT"]) {
    assert.ok(calendar.includes(field), `Expected calendar field ${field}`);
  }
});

test("requires parent login before exporting a calendar", async () => {
  const response = await fetch(`${baseUrl}/api/calendar/afternoon.ics`);

  assert.equal(response.status, 401);
  assert.match(await response.text(), /đăng nhập/);
});

test("includes only the authenticated parent's own timetable in calendar exports", async (t) => {
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date("2026-12-01T10:00:00.000Z"),
  });
  const user = await db.createParentUser("calendar.parent", "unused-test-hash");
  const student = await db.createParentStudent(user.id, {
    ho_va_ten: "Học sinh riêng",
    lop: "12B",
  });
  await db.addManualLessons(student.id, [{
    thu: "Thứ 4",
    buoi: "Chiều",
    tiet: "1",
    mon_hoc: "Vật lý",
    phong_hoc: "P.2",
    giao_vien: "GV B",
    loai_tiet: "Học thêm",
    ghi_chu: "",
    gio_bat_dau: "14:00",
    gio_ket_thuc: "15:00",
  }]);
  assert.equal((await db.listParentStudents(user.id))[0].lessons.length, 1);

  const url = `${baseUrl}/api/calendar/afternoon.ics?mode=ho_va_ten&ho_va_ten=${encodeURIComponent(student.ho_va_ten)}`;
  const cookie = `tkb_parent_session=${createParentSessionToken(user.id)}`;
  const parentTimetableResponse = await fetch(`${baseUrl}/api/parents/timetable`, {
    headers: { Cookie: cookie },
  });
  const parentTimetable = await parentTimetableResponse.json();
  assert.equal(parentTimetable.lessons.length, 1);
  assert.ok(buildAfternoonCalendar(parentTimetable.lessons, {
    effectiveDate: "2026-10-19",
    now: new Date(),
    timeZone: "Asia/Ho_Chi_Minh",
    entityLabel: student.ho_va_ten,
  }));
  const anonymousResponse = await fetch(url);
  assert.equal(anonymousResponse.status, 401);

  const response = await fetch(url, {
    headers: { Cookie: cookie },
  });
  const calendar = await response.text();

  assert.equal(response.status, 200, calendar);
  assert.match(calendar, /SUMMARY:Đi học buổi chiều - 12B/);
  assert.match(calendar, /Tiết 1: Vật lý \(GV: GV B\\, Phòng: P\.2\)/);
});
