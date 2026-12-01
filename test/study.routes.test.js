import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import test, { after, before } from "node:test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const testDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tkb-study-test-"));
process.env.NODE_ENV = "test";
process.env.TURSO_DATABASE_URL = pathToFileURL(path.join(testDataDir, "study.db")).href;
process.env.TURSO_AUTH_TOKEN = "";
process.env.ADMIN_USERNAME = "admin";
process.env.ADMIN_PASSWORD = "test-password";
process.env.ADMIN_SESSION_SECRET = "study-test-secret-with-at-least-32-bytes";
process.env.ADMIN_COOKIE_NAME = "study_test_session";

const [{ default: app }, { createAdminSessionToken }, db] = await Promise.all([
  import("../src/server.js"),
  import("../src/lib/auth.js"),
  import("../src/lib/db.js"),
]);
const adminCookie = `study_test_session=${createAdminSessionToken("admin")}`;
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

test("admin can view read-only statistics and details for all manually added students", async () => {
  const unauthorized = await fetch(`${baseUrl}/api/manage/students`);
  assert.equal(unauthorized.status, 401);
  assert.equal((await fetch(`${baseUrl}/manage`, { headers: { Cookie: adminCookie } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/parents`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/schedule-edit`)).status, 200);

  const student = await db.addManualStudent({ ho_va_ten: "Nguyễn An", lop: "10A" });
  const parentUser = await db.createParentUser("overview.parent", "unused-test-hash");
  const parentStudent = await db.createParentStudent(parentUser.id, {
    ho_va_ten: "Học sinh riêng",
    lop: "10B",
  });
  await db.addManualLessons(student.id, [{
    thu: "Thứ 2",
    buoi: "Tối",
    tiet: "1",
    mon_hoc: "Toán",
    loai_tiet: "Học thêm",
    giao_vien: "",
    phong_hoc: "",
    ghi_chu: "",
    gio_bat_dau: "18:30",
    gio_ket_thuc: "20:00",
  }]);
  const overviewResponse = await fetch(`${baseUrl}/api/manage/students`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(overviewResponse.status, 200);
  const overview = await overviewResponse.json();
  assert.equal(overview.summary.totalStudents, 2);
  assert.equal(overview.summary.totalLessons, 1);
  assert.deepEqual(Object.keys(overview.summary).sort(), ["totalLessons", "totalStudents"]);
  assert.deepEqual(
    overview.students.map(({ ho_va_ten }) => ho_va_ten),
    ["Nguyễn An", "Học sinh riêng"]
  );
  const parentDetailsResponse = await fetch(`${baseUrl}/api/manage/students/${parentStudent.id}`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(parentDetailsResponse.status, 200);
  assert.equal((await parentDetailsResponse.json()).student.ho_va_ten, "Học sinh riêng");

  const detailsResponse = await fetch(`${baseUrl}/api/manage/students/${student.id}`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(detailsResponse.status, 200);
  const details = await detailsResponse.json();
  assert.equal(details.student.ho_va_ten, "Nguyễn An");
  assert.equal(details.lessons[0].mon_hoc, "Toán");
  assert.equal("records" in details, false);

  const invalidDetailsResponse = await fetch(`${baseUrl}/api/manage/students/not-an-id`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(invalidDetailsResponse.status, 400);
  const removedWriteRoute = await fetch(`${baseUrl}/api/manage/students`, {
    method: "POST",
    headers: { Cookie: adminCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ ho_va_ten: "Không được thêm", lop: "10A" }),
  });
  assert.equal(removedWriteRoute.status, 404);
});

test("parent accounts can manage only their students and track learned lessons", async () => {
  const register = async (username) => {
    const response = await fetch(`${baseUrl}/api/parents/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password: "parent-test-password" }),
    });
    assert.equal(response.status, 201);
    return response.headers.get("set-cookie").split(";")[0];
  };
  const parentCookie = await register("parent.one");
  const otherParentCookie = await register("parent.two");
  const loginResponse = await fetch(`${baseUrl}/api/parents/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "parent.one", password: "parent-test-password" }),
  });
  assert.equal(loginResponse.status, 200);
  const loginCookie = loginResponse.headers.get("set-cookie").split(";")[0];
  const sessionResponse = await fetch(`${baseUrl}/api/parents/session`, {
    headers: { Cookie: loginCookie },
  });
  assert.equal((await sessionResponse.json()).authenticated, true);

  const createResponse = await fetch(`${baseUrl}/api/parents/students`, {
    method: "POST",
    headers: { Cookie: parentCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ ho_va_ten: "Học sinh tài khoản", lop: "12B" }),
  });
  assert.equal(createResponse.status, 201);
  const { student } = await createResponse.json();
  const emptyTimetableResponse = await fetch(`${baseUrl}/api/parents/timetable`, {
    headers: { Cookie: parentCookie },
  });
  const emptyTimetable = await emptyTimetableResponse.json();
  assert.equal(emptyTimetable.authenticated, true);
  assert.deepEqual(emptyTimetable.lessons, []);
  assert.ok(emptyTimetable.filters.ho_va_ten.includes(student.ho_va_ten));

  const invalidUpdateResponse = await fetch(`${baseUrl}/api/parents/students/${student.id}`, {
    method: "PUT",
    headers: { Cookie: parentCookie, "Content-Type": "application/json" },
    body: JSON.stringify({
      ho_va_ten: student.ho_va_ten,
      lop: student.lop,
      lessons: [{
        thu: "Thứ 3", buoi: "Tối", tiet: "2", mon_hoc: "Toán",
        loai_tiet: "Học thêm", giao_vien: "", phong_hoc: "", ghi_chu: "",
      }],
    }),
  });
  assert.equal(invalidUpdateResponse.status, 400);

  const updateResponse = await fetch(`${baseUrl}/api/parents/students/${student.id}`, {
    method: "PUT",
    headers: { Cookie: parentCookie, "Content-Type": "application/json" },
    body: JSON.stringify({
      ho_va_ten: student.ho_va_ten,
      lop: student.lop,
      lessons: [{
        thu: "Thứ 3", buoi: "Tối", tiet: "2", mon_hoc: "Toán",
        loai_tiet: "Học thêm", giao_vien: "", phong_hoc: "", ghi_chu: "",
        gio_bat_dau: "19:00", gio_ket_thuc: "20:30",
      }],
    }),
  });
  assert.equal(updateResponse.status, 200);

  const parentTimetableResponse = await fetch(`${baseUrl}/api/parents/timetable`, {
    headers: { Cookie: parentCookie },
  });
  assert.equal(parentTimetableResponse.status, 200);
  const parentTimetable = await parentTimetableResponse.json();
  assert.equal(parentTimetable.authenticated, true);
  assert.equal(parentTimetable.lessons.length, 1);
  assert.equal(parentTimetable.lessons[0].mon_hoc, "Toán");
  assert.equal(parentTimetable.lessons[0].tiet, "1");
  assert.equal(parentTimetable.lessons[0].gio_bat_dau, "19:00");
  assert.equal(parentTimetable.lessons[0].gio_ket_thuc, "20:30");
  assert.equal(parentTimetable.students[0].id, student.id);
  assert.equal(parentTimetable.lessons[0].student_id, student.id);
  assert.ok(parentTimetable.filters.ho_va_ten.includes(student.ho_va_ten));

  const otherTimetableResponse = await fetch(`${baseUrl}/api/parents/timetable`, {
    headers: { Cookie: otherParentCookie },
  });
  const otherTimetable = await otherTimetableResponse.json();
  assert.equal(otherTimetable.authenticated, true);
  assert.deepEqual(otherTimetable.lessons, []);
  const anonymousTimetable = await fetch(`${baseUrl}/api/parents/timetable`);
  assert.deepEqual((await anonymousTimetable.json()).lessons, []);

  const ownStudents = await fetch(`${baseUrl}/api/parents/students`, {
    headers: { Cookie: parentCookie },
  });
  assert.equal((await ownStudents.json()).length, 1);
  const otherStudents = await fetch(`${baseUrl}/api/parents/students`, {
    headers: { Cookie: otherParentCookie },
  });
  assert.deepEqual(await otherStudents.json(), []);

  const publicLessons = await fetch(
    `${baseUrl}/api/lessons?ho_va_ten=${encodeURIComponent(student.ho_va_ten)}`
  );
  assert.deepEqual(await publicLessons.json(), []);

  const forbiddenUpdate = await fetch(`${baseUrl}/api/parents/students/${student.id}`, {
    method: "PUT",
    headers: { Cookie: otherParentCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ ho_va_ten: "Đổi tên", lop: "12B", lessons: [] }),
  });
  assert.equal(forbiddenUpdate.status, 404);
  const forbiddenDelete = await fetch(`${baseUrl}/api/parents/students/${student.id}`, {
    method: "DELETE",
    headers: { Cookie: otherParentCookie },
  });
  assert.equal(forbiddenDelete.status, 404);

  const learnedLesson = {
    date: "2026-12-01",
    session: "Tối",
    period: "Tiết 1",
    subject: "Toán",
    teacher: "",
  };
  const unauthorizedLearnedLesson = await fetch(
    `${baseUrl}/api/parents/students/${student.id}/learned-lessons`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(learnedLesson),
    }
  );
  assert.equal(unauthorizedLearnedLesson.status, 401);
  const recordedLearnedLesson = await fetch(
    `${baseUrl}/api/parents/students/${student.id}/learned-lessons`,
    {
      method: "POST",
      headers: { Cookie: parentCookie, "Content-Type": "application/json" },
      body: JSON.stringify(learnedLesson),
    }
  );
  assert.equal(recordedLearnedLesson.status, 200);
  const duplicateLearnedLesson = await fetch(
    `${baseUrl}/api/parents/students/${student.id}/learned-lessons`,
    {
      method: "POST",
      headers: { Cookie: parentCookie, "Content-Type": "application/json" },
      body: JSON.stringify(learnedLesson),
    }
  );
  assert.equal(duplicateLearnedLesson.status, 409);
  const wrongLearnedLesson = await fetch(
    `${baseUrl}/api/parents/students/${student.id}/learned-lessons`,
    {
      method: "POST",
      headers: { Cookie: parentCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ ...learnedLesson, subject: "Vật lý" }),
    }
  );
  assert.equal(wrongLearnedLesson.status, 400);
  const otherParentLearnedLesson = await fetch(
    `${baseUrl}/api/parents/students/${student.id}/learned-lessons`,
    {
      method: "POST",
      headers: { Cookie: otherParentCookie, "Content-Type": "application/json" },
      body: JSON.stringify(learnedLesson),
    }
  );
  assert.equal(otherParentLearnedLesson.status, 404);

  const reportResponse = await fetch(
    `${baseUrl}/api/parents/students/${student.id}/learned-lessons`,
    { headers: { Cookie: parentCookie } }
  );
  assert.equal(reportResponse.status, 200);
  const report = await reportResponse.json();
  assert.equal(report.learnedLessons.length, 1);
  assert.equal(report.learnedLessons[0].subject, "Toán");
  assert.equal(report.learnedLessons[0].date, learnedLesson.date);
  assert.equal(report.learnedLessons[0].period, "1");

  const forbiddenReport = await fetch(
    `${baseUrl}/api/parents/students/${student.id}/learned-lessons`,
    { headers: { Cookie: otherParentCookie } }
  );
  assert.equal(forbiddenReport.status, 404);
});

test("parent accounts require a configured session signing secret", async () => {
  const sessionSecret = process.env.ADMIN_SESSION_SECRET;
  delete process.env.ADMIN_SESSION_SECRET;
  try {
    const registerResponse = await fetch(`${baseUrl}/api/parents/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "secret-check", password: "parent-test-password" }),
    });
    assert.equal(registerResponse.status, 503);
    const studentsResponse = await fetch(`${baseUrl}/api/parents/students`);
    assert.equal(studentsResponse.status, 503);
  } finally {
    process.env.ADMIN_SESSION_SECRET = sessionSecret;
  }
});

test("admin authentication requires a sufficiently long session signing secret", async () => {
  const sessionSecret = process.env.ADMIN_SESSION_SECRET;
  delete process.env.ADMIN_SESSION_SECRET;
  try {
    const statusResponse = await fetch(`${baseUrl}/api/admin/session`);
    assert.deepEqual(await statusResponse.json(), { authenticated: false, configured: false });

    const loginResponse = await fetch(`${baseUrl}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "test-password" }),
    });
    assert.equal(loginResponse.status, 503);

    const adminResponse = await fetch(`${baseUrl}/api/manage/students`);
    assert.equal(adminResponse.status, 503);
  } finally {
    process.env.ADMIN_SESSION_SECRET = sessionSecret;
  }
});

test("parent registration accepts a simple six-character password", async () => {
  const credentials = { username: "simple.pass", password: "123456" };
  const registerResponse = await fetch(`${baseUrl}/api/parents/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  assert.equal(registerResponse.status, 201);

  const loginResponse = await fetch(`${baseUrl}/api/parents/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  assert.equal(loginResponse.status, 200);
});
