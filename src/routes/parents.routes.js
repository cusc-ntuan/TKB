import {
  PARENT_COOKIE_NAME,
  PARENT_SESSION_SECONDS,
  createParentSessionToken,
  getParentUserId,
  isSessionSecretConfigured,
  requireParent,
} from "../lib/auth.js";
import {
  createParentStudent,
  createParentUser,
  getParentLearnedLessonsForStudent,
  getParentUserById,
  getParentUserByUsername,
  listParentStudents,
  recordParentLearnedLesson,
  removeParentStudent,
  updateParentStudent,
} from "../lib/db.js";
import { hashParentPassword, verifyParentPassword } from "../lib/parent-password.js";
import { parseManualLesson, SESSIONS, text, validDate } from "../lib/study-validation.js";

const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ENTRIES = 10_000;
const requestsByAddress = new Map();
const dummyPasswordHash = await hashParentPassword("parent-login-timing-placeholder");

function isRateLimited(ip, action, limit, now = Date.now()) {
  const key = `${action}:${ip}`;
  const requests = (requestsByAddress.get(key) || [])
    .filter((time) => now - time < RATE_LIMIT_WINDOW_MS);
  if (requests.length >= limit) {
    requestsByAddress.set(key, requests);
    return true;
  }
  requests.push(now);
  requestsByAddress.delete(key);
  requestsByAddress.set(key, requests);
  if (requestsByAddress.size > RATE_LIMIT_MAX_ENTRIES) {
    requestsByAddress.delete(requestsByAddress.keys().next().value);
  }
  return false;
}

function requestAddress(req) {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function setParentCookie(res, userId) {
  res.cookie(PARENT_COOKIE_NAME, createParentSessionToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PARENT_SESSION_SECONDS * 1000,
  });
}

function parseCredentials(body) {
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = body?.password;
  if (!USERNAME_PATTERN.test(username)) {
    throw new Error("Tên đăng nhập phải dài 3–32 ký tự và chỉ gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.");
  }
  if (typeof password !== "string" || password.length < 6 || password.length > 128) {
    throw new Error("Mật khẩu phải có từ 6 đến 128 ký tự.");
  }
  return { username, password };
}

function parseStudentProfile(body) {
  return {
    ho_va_ten: text(body?.ho_va_ten, "Họ tên học sinh", 120, true),
    lop: text(body?.lop, "Lớp", 40, true),
  };
}

function parseStudentUpdate(body) {
  const profile = parseStudentProfile(body);
  if (!Array.isArray(body?.lessons) || body.lessons.length > 100) {
    throw new Error("Thời khóa biểu phải có tối đa 100 tiết.");
  }
  return { ...profile, lessons: body.lessons.map(parseManualLesson) };
}

function parseLearnedLessonConfirmation(body) {
  const sessionDate = text(body?.date, "Ngày học", 10, true);
  if (!validDate(sessionDate)) throw new Error("Ngày học không hợp lệ.");
  const session = text(body?.session, "Buổi", 10, true);
  if (!SESSIONS.has(session)) throw new Error("Buổi học không hợp lệ.");
  const period = text(body?.period, "Tiết", 20, true);
  if (!/^(?:[1-9]|1[0-2]|tiết\s*(?:[1-9]|1[0-2]))$/i.test(period)) {
    throw new Error("Tiết học phải từ 1 đến 12.");
  }
  return {
    sessionDate,
    session,
    period: period.replace(/^tiết\s*/i, ""),
    subject: text(body?.subject, "Môn học", 100, true),
    teacher: text(body?.teacher, "Giáo viên", 120),
  };
}

function registerParentsRoutes(app) {
  app.get("/api/parents/session", async (req, res) => {
    const userId = getParentUserId(req);
    if (!userId) return res.json({ authenticated: false });
    try {
      const user = await getParentUserById(userId);
      if (!user) return res.json({ authenticated: false });
      return res.json({ authenticated: true, user });
    } catch (error) {
      console.error("[database] Không thể xác minh tài khoản phụ huynh", { error: error?.name || "Error" });
      return res.status(500).json({ error: "Không thể xác minh tài khoản phụ huynh." });
    }
  });

  app.get("/api/parents/timetable", async (req, res) => {
    res.set("Cache-Control", "no-store, private");
    const userId = getParentUserId(req);
    if (!userId) return res.json({ authenticated: false, lessons: [], filters: {}, students: [] });
    try {
      const user = await getParentUserById(userId);
      if (!user) return res.json({ authenticated: false, lessons: [], filters: {}, students: [] });

      const students = await listParentStudents(userId);
      const filterKeys = ["lop", "giao_vien", "ho_va_ten", "thu", "buoi", "mon_hoc"];
      const filterValues = Object.fromEntries(filterKeys.map((key) => [key, new Set()]));
      const lessons = [];
      for (const student of students) {
        filterValues.lop.add(student.lop);
        filterValues.ho_va_ten.add(student.ho_va_ten);
        for (const lesson of student.lessons) {
          lessons.push({
            ...lesson,
            student_id: student.id,
            ho_va_ten: student.ho_va_ten,
            lop: student.lop,
          });
          for (const key of filterKeys) {
            if (lesson[key]) filterValues[key].add(lesson[key]);
          }
        }
      }
      const filters = Object.fromEntries(filterKeys.map((key) => [
        key,
        [...filterValues[key]].sort((a, b) => a.localeCompare(b, "vi")),
      ]));
      return res.json({ authenticated: true, lessons, filters, students });
    } catch (error) {
      console.error("[database] Không thể tải thời khóa biểu phụ huynh", { error: error?.name || "Error" });
      return res.status(500).json({ error: "Không thể tải thời khóa biểu phụ huynh." });
    }
  });

  app.post("/api/parents/register", async (req, res) => {
    if (!isSessionSecretConfigured()) {
      return res.status(503).json({
        error: "Tài khoản phụ huynh chưa khả dụng. ADMIN_SESSION_SECRET cần được cấu hình tối thiểu 32 byte.",
      });
    }
    if (isRateLimited(requestAddress(req), "register", 4)) {
      return res.status(429).json({ error: "Đã vượt số lần đăng ký. Vui lòng thử lại sau." });
    }
    let credentials;
    try {
      credentials = parseCredentials(req.body);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    try {
      const passwordHash = await hashParentPassword(credentials.password);
      const user = await createParentUser(credentials.username, passwordHash);
      setParentCookie(res, user.id);
      return res.status(201).json({ authenticated: true, user });
    } catch (error) {
      if (error.message?.includes("UNIQUE constraint failed")) {
        return res.status(409).json({ error: "Tên đăng nhập đã được sử dụng." });
      }
      console.error("[database] Không thể đăng ký tài khoản phụ huynh", { error: error?.name || "Error" });
      return res.status(500).json({ error: "Không thể đăng ký tài khoản phụ huynh." });
    }
  });

  app.post("/api/parents/login", async (req, res) => {
    if (!isSessionSecretConfigured()) {
      return res.status(503).json({
        error: "Tài khoản phụ huynh chưa khả dụng. ADMIN_SESSION_SECRET cần được cấu hình tối thiểu 32 byte.",
      });
    }
    if (isRateLimited(requestAddress(req), "login", 12)) {
      return res.status(429).json({ error: "Đăng nhập quá nhiều lần. Vui lòng thử lại sau." });
    }
    let credentials;
    try {
      credentials = parseCredentials(req.body);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    try {
      const user = await getParentUserByUsername(credentials.username);
      const passwordValid = await verifyParentPassword(
        credentials.password,
        user?.passwordHash || dummyPasswordHash
      );
      if (!user || !passwordValid) {
        return res.status(401).json({ error: "Tên đăng nhập hoặc mật khẩu không đúng." });
      }
      setParentCookie(res, user.id);
      return res.json({ authenticated: true, user: { id: user.id, username: user.username } });
    } catch (error) {
      console.error("[database] Không thể đăng nhập tài khoản phụ huynh", { error: error?.name || "Error" });
      return res.status(500).json({ error: "Không thể đăng nhập tài khoản phụ huynh." });
    }
  });

  app.post("/api/parents/logout", (_req, res) => {
    res.clearCookie(PARENT_COOKIE_NAME, { path: "/" });
    res.json({ authenticated: false });
  });

  app.get("/api/parents/students", requireParent, async (req, res) => {
    try {
      res.json(await listParentStudents(req.parentUserId));
    } catch (error) {
      console.error("[database] Không thể tải hồ sơ học sinh của phụ huynh", { error: error?.name || "Error" });
      res.status(500).json({ error: "Không thể tải danh sách học sinh." });
    }
  });

  app.post("/api/parents/students", requireParent, async (req, res) => {
    let profile;
    try {
      profile = parseStudentProfile(req.body);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    try {
      const student = await createParentStudent(req.parentUserId, profile);
      return res.status(201).json({ student, message: "Đã thêm học sinh." });
    } catch (error) {
      if (error.message?.includes("UNIQUE constraint failed")) {
        return res.status(409).json({ error: "Học sinh này đã có trong tài khoản." });
      }
      console.error("[database] Không thể thêm học sinh cho phụ huynh", { error: error?.name || "Error" });
      return res.status(500).json({ error: "Không thể thêm học sinh." });
    }
  });

  app.put("/api/parents/students/:studentId", requireParent, async (req, res) => {
    const studentId = Number(req.params.studentId);
    if (!Number.isSafeInteger(studentId) || studentId < 1) {
      return res.status(400).json({ error: "Mã học sinh không hợp lệ." });
    }
    let student;
    try {
      student = parseStudentUpdate(req.body);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    try {
      const updated = await updateParentStudent(req.parentUserId, studentId, student);
      return res.json({ student: updated, message: "Đã cập nhật hồ sơ và thời khóa biểu." });
    } catch (error) {
      if (error.message === "Không tìm thấy học sinh trong tài khoản này.") {
        return res.status(404).json({ error: error.message });
      }
      if (error.message?.includes("UNIQUE constraint failed")) {
        return res.status(409).json({ error: "Học sinh cùng tên và lớp đã có trong tài khoản." });
      }
      console.error("[database] Không thể cập nhật hồ sơ học sinh", { error: error?.name || "Error" });
      return res.status(500).json({ error: "Không thể cập nhật hồ sơ học sinh." });
    }
  });

  app.delete("/api/parents/students/:studentId", requireParent, async (req, res) => {
    const studentId = Number(req.params.studentId);
    if (!Number.isSafeInteger(studentId) || studentId < 1) {
      return res.status(400).json({ error: "Mã học sinh không hợp lệ." });
    }
    try {
      await removeParentStudent(req.parentUserId, studentId);
      return res.json({ message: "Đã xóa học sinh và dữ liệu liên quan." });
    } catch (error) {
      if (error.message === "Không tìm thấy học sinh trong tài khoản này.") {
        return res.status(404).json({ error: error.message });
      }
      console.error("[database] Không thể xóa hồ sơ học sinh", { error: error?.name || "Error" });
      return res.status(500).json({ error: "Không thể xóa hồ sơ học sinh." });
    }
  });

  app.get("/api/parents/students/:studentId/learned-lessons", requireParent, async (req, res) => {
    const studentId = Number(req.params.studentId);
    if (!Number.isSafeInteger(studentId) || studentId < 1) {
      return res.status(400).json({ error: "Mã học sinh không hợp lệ." });
    }
    try {
      const report = await getParentLearnedLessonsForStudent(req.parentUserId, studentId);
      if (!report) return res.status(404).json({ error: "Không tìm thấy học sinh trong tài khoản này." });
      return res.json(report);
    } catch (error) {
      console.error("[database] Không thể tải thống kê tiết đã học", { error: error?.name || "Error" });
      return res.status(500).json({ error: "Không thể tải thống kê tiết đã học." });
    }
  });

  app.post("/api/parents/students/:studentId/learned-lessons", requireParent, async (req, res) => {
    const studentId = Number(req.params.studentId);
    if (!Number.isSafeInteger(studentId) || studentId < 1) {
      return res.status(400).json({ error: "Mã học sinh không hợp lệ." });
    }
    let lesson;
    try {
      lesson = parseLearnedLessonConfirmation(req.body);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    try {
      const result = await recordParentLearnedLesson(req.parentUserId, studentId, lesson);
      if (!result.saved) {
        return res.status(409).json({ error: "Tiết học này đã được xác nhận trước đó." });
      }
      return res.json({ message: "Đã xác nhận tiết học." });
    } catch (error) {
      if (error.message === "Không tìm thấy học sinh trong tài khoản này.") {
        return res.status(404).json({ error: error.message });
      }
      if (error.message === "Không tìm thấy tiết học này trong thời khóa biểu của học sinh vào ngày đã chọn.") {
        return res.status(400).json({ error: error.message });
      }
      if (error.message === "Tiết học này đã được xác nhận trước đó.") {
        return res.status(409).json({ error: error.message });
      }
      console.error("[database] Không thể xác nhận tiết học", { error: error?.name || "Error" });
      return res.status(500).json({ error: "Không thể xác nhận tiết học." });
    }
  });
}

export { registerParentsRoutes };
