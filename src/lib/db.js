import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { config, env } from "../config.js";
import { parseExcelBuffer } from "./excel.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tursoUrl = config.database.turso.url;
const tursoToken = config.database.turso.authToken;
const isTestFileDatabase = env.NODE_ENV === "test" && tursoUrl?.startsWith("file:");

if (!tursoUrl || (!tursoToken && !isTestFileDatabase)) {
  throw new Error("Cần cấu hình TURSO_DATABASE_URL và TURSO_AUTH_TOKEN để kết nối Turso.");
}

async function dataStatus() {
  await initialize();
  const result = await client.execute({
    sql: "SELECT key, value FROM app_metadata WHERE key IN ('dataset_updated_at', 'effective_date')",
  });
  const metadata = new Map(result.rows.map(({ key, value }) => [key, value]));
  return {
    updatedAt: metadata.get("dataset_updated_at") || null,
    effectiveDate: metadata.get("effective_date") || null,
  };
}

if (!isTestFileDatabase && !/^https:\/\/|^libsql:\/\//.test(tursoUrl)) {
  throw new Error("TURSO_DATABASE_URL phải là URL Turso (libsql:// hoặc https://).");
}

const client = createClient(
  isTestFileDatabase
    ? { url: tursoUrl }
    : { url: tursoUrl, authToken: tursoToken }
);
const MAX_LESSONS_CACHE_ENTRIES = 100;
const INSERT_BATCH_SIZE = 500;
const CACHE_TTL_MS = 30_000;
const LESSON_FIELDS = [
  "ho_va_ten",
  "lop",
  "thu",
  "buoi",
  "tiet",
  "mon_hoc",
  "phong_hoc",
  "giao_vien",
  "loai_tiet",
  "ghi_chu",
];
const lessonsCache = new Map();
let filtersCache;
let statsCache;
let initialization;

function clearCache() {
  lessonsCache.clear();
  filtersCache = undefined;
  statsCache = undefined;
}

function setLessonsCache(key, value) {
  if (lessonsCache.size >= MAX_LESSONS_CACHE_ENTRIES) {
    lessonsCache.delete(lessonsCache.keys().next().value);
  }
  lessonsCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

function getCache(cache) {
  if (!cache || cache.expiresAt <= Date.now()) return undefined;
  return cache.value;
}

function rowToObject(row, fields) {
  return Object.fromEntries(fields.map((field) => [field, row[field]]));
}

async function insertRows(transaction, rows) {
  const sql = `INSERT INTO lessons (${LESSON_FIELDS.join(", ")})
    VALUES (${LESSON_FIELDS.map(() => "?").join(", ")})`;

  for (let start = 0; start < rows.length; start += INSERT_BATCH_SIZE) {
    const statements = rows.slice(start, start + INSERT_BATCH_SIZE).map((row) => [
      sql,
      LESSON_FIELDS.map((field) => row[field] ?? ""),
    ]);
    await transaction.batch(statements);
  }
}

async function replaceRows(rows, effectiveDate) {
  const transaction = await client.transaction("write");
  try {
    await transaction.execute("DELETE FROM lessons");
    await insertRows(transaction, rows);
    await transaction.execute({
      sql: `INSERT INTO app_metadata (key, value) VALUES ('dataset_updated_at', ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      args: [new Date().toISOString()],
    });
    if (effectiveDate) {
      await transaction.execute({
        sql: `INSERT INTO app_metadata (key, value) VALUES ('effective_date', ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        args: [effectiveDate],
      });
    }
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function initialize() {
  if (!initialization) {
    const startedAt = Date.now();
    console.info("[database] Bắt đầu khởi tạo", {
      provider: isTestFileDatabase ? "test" : "Turso",
    });
    initialization = (async () => {
      await client.batch([
        [`CREATE TABLE IF NOT EXISTS lessons (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ho_va_ten TEXT NOT NULL DEFAULT '',
          lop TEXT NOT NULL DEFAULT '',
          thu TEXT NOT NULL DEFAULT '',
          buoi TEXT NOT NULL DEFAULT '',
          tiet TEXT NOT NULL DEFAULT '',
          mon_hoc TEXT NOT NULL DEFAULT '',
          phong_hoc TEXT NOT NULL DEFAULT '',
          giao_vien TEXT NOT NULL DEFAULT '',
          loai_tiet TEXT NOT NULL DEFAULT '',
          ghi_chu TEXT NOT NULL DEFAULT ''
        )`],
        [`CREATE TABLE IF NOT EXISTS app_metadata (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL DEFAULT ''
        )`],
        [`CREATE TABLE IF NOT EXISTS parent_users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT NOT NULL COLLATE NOCASE UNIQUE,
          password_hash TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`],
        [`CREATE TABLE IF NOT EXISTS manual_students (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ho_va_ten TEXT NOT NULL,
          lop TEXT NOT NULL DEFAULT '',
          owner_user_id INTEGER,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`],
        [`CREATE TABLE IF NOT EXISTS manual_lessons (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          student_id INTEGER NOT NULL,
          thu TEXT NOT NULL,
          buoi TEXT NOT NULL,
          tiet TEXT NOT NULL,
          mon_hoc TEXT NOT NULL,
          phong_hoc TEXT NOT NULL DEFAULT '',
          giao_vien TEXT NOT NULL DEFAULT '',
          loai_tiet TEXT NOT NULL DEFAULT '',
          ghi_chu TEXT NOT NULL DEFAULT '',
          gio_bat_dau TEXT NOT NULL DEFAULT '',
          gio_ket_thuc TEXT NOT NULL DEFAULT ''
        )`],
        [`CREATE TABLE IF NOT EXISTS student_attendance (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          student_id INTEGER NOT NULL,
          session_date TEXT NOT NULL,
          session TEXT NOT NULL,
          status TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(student_id, session_date, session)
        )`],
        ["INSERT OR IGNORE INTO app_metadata (key, value) VALUES ('dataset_updated_at', '')"],
        ["INSERT OR IGNORE INTO app_metadata (key, value) VALUES ('effective_date', '')"],
        ["CREATE INDEX IF NOT EXISTS idx_lessons_lop ON lessons(lop)"],
        ["CREATE INDEX IF NOT EXISTS idx_lessons_gv ON lessons(giao_vien)"],
        ["CREATE INDEX IF NOT EXISTS idx_lessons_phong ON lessons(phong_hoc)"],
        ["CREATE INDEX IF NOT EXISTS idx_lessons_ten ON lessons(ho_va_ten)"],
        ["CREATE INDEX IF NOT EXISTS idx_lessons_thu ON lessons(thu)"],
      ], "write");

      const manualLessonColumns = await client.execute("PRAGMA table_info(manual_lessons)");
      for (const columnName of ["gio_bat_dau", "gio_ket_thuc"]) {
        if (!manualLessonColumns.rows.some((column) => column.name === columnName)) {
          await client.execute(
            `ALTER TABLE manual_lessons ADD COLUMN ${columnName} TEXT NOT NULL DEFAULT ''`
          );
        }
      }

      const studentColumns = await client.execute("PRAGMA table_info(manual_students)");
      const hasOwnerUserId = studentColumns.rows.some((column) => column.name === "owner_user_id");
      const hasAccessCodeHash = studentColumns.rows.some((column) => column.name === "access_code_hash");
      if (!hasOwnerUserId || hasAccessCodeHash) {
        const transaction = await client.transaction("write");
        try {
          await transaction.execute(`CREATE TABLE manual_students_next (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ho_va_ten TEXT NOT NULL,
            lop TEXT NOT NULL DEFAULT '',
            owner_user_id INTEGER,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`);
          await transaction.execute(`INSERT INTO manual_students_next
            (id, ho_va_ten, lop, owner_user_id, created_at)
            SELECT id, ho_va_ten, lop, ${hasOwnerUserId ? "owner_user_id" : "NULL"}, created_at
            FROM manual_students`);
          await transaction.execute("DROP TABLE manual_students");
          await transaction.execute("ALTER TABLE manual_students_next RENAME TO manual_students");
          await transaction.commit();
        } catch (error) {
          await transaction.rollback();
          throw error;
        }
      }

      await client.batch([
        ["CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_student_identity ON manual_students(ho_va_ten, lop) WHERE owner_user_id IS NULL"],
        ["CREATE UNIQUE INDEX IF NOT EXISTS idx_parent_student_identity ON manual_students(owner_user_id, ho_va_ten, lop) WHERE owner_user_id IS NOT NULL"],
      ], "write");

      const workbookPath = path.join(__dirname, "..", "..", "data", "TKB.xlsx");
      const currentTotal = Number(
        (await client.execute("SELECT COUNT(*) AS total FROM lessons")).rows[0].total
      );
      let imported = 0;
      let seededFromWorkbook = false;
      if (currentTotal === 0 && fs.existsSync(workbookPath)) {
        const rows = await parseExcelBuffer(fs.readFileSync(workbookPath));
        await replaceRows(rows);
        imported = rows.length;
        seededFromWorkbook = true;
      }
      const total = currentTotal || imported;
      console.info("[database] Khởi tạo hoàn tất", {
        rows: total,
        seededFromWorkbook,
        durationMs: Date.now() - startedAt,
      });
    })().catch((error) => {
      console.error("[database] Khởi tạo thất bại", {
        error: error?.name || "Error",
        durationMs: Date.now() - startedAt,
      });
      throw error;
    });
  }

  await initialization;
}

async function replaceAll(rows, effectiveDate) {
  await initialize();
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("File không có dòng thời khóa biểu hợp lệ; dữ liệu hiện tại được giữ nguyên.");
  }
  await replaceRows(rows, effectiveDate);
  clearCache();
  return { imported: rows.length };
}

async function listLessons(filters = {}) {
  await initialize();
  const cacheKey = JSON.stringify({
    lop: filters.lop || "",
    giao_vien: filters.giao_vien || "",
    ho_va_ten: filters.ho_va_ten || "",
    thu: filters.thu || "",
    buoi: filters.buoi || "",
    mon_hoc: filters.mon_hoc || "",
    q: filters.q || "",
  });
  const cachedLessons = getCache(lessonsCache.get(cacheKey));
  if (cachedLessons) return cachedLessons;

  const where = [];
  const args = [];

  for (const key of ["lop", "giao_vien", "ho_va_ten", "thu", "buoi", "mon_hoc"]) {
    if (filters[key]) {
      if (key === "thu" && ["CN", "Chủ nhật"].includes(filters.thu)) {
        where.push(`${key} IN (?, ?)`);
        args.push("CN", "Chủ nhật");
      } else {
        where.push(`${key} = ?`);
        args.push(filters[key]);
      }
    }
  }

  if (filters.q) {
    where.push(`(
      ho_va_ten LIKE ? OR lop LIKE ? OR mon_hoc LIKE ? OR
      phong_hoc LIKE ? OR giao_vien LIKE ? OR ghi_chu LIKE ?
    )`);
    const searchTerm = `%${filters.q}%`;
    args.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
  }

  const result = await client.execute({
    sql: `
      SELECT * FROM (
        SELECT id, ho_va_ten, lop, thu, buoi, tiet, mon_hoc, phong_hoc, giao_vien, loai_tiet, ghi_chu,
          '' AS gio_bat_dau, '' AS gio_ket_thuc
        FROM lessons
        UNION ALL
        SELECT -manual_lessons.id AS id, manual_students.ho_va_ten, manual_students.lop,
          manual_lessons.thu, manual_lessons.buoi, manual_lessons.tiet, manual_lessons.mon_hoc,
          manual_lessons.phong_hoc, manual_lessons.giao_vien, manual_lessons.loai_tiet, manual_lessons.ghi_chu,
          manual_lessons.gio_bat_dau, manual_lessons.gio_ket_thuc
        FROM manual_lessons
        JOIN manual_students ON manual_students.id = manual_lessons.student_id
        WHERE manual_students.owner_user_id IS NULL
      )
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY lop, thu, buoi, CAST(tiet AS INTEGER), tiet, ho_va_ten
    `,
    args,
  });
  const lessons = result.rows.map((row) => rowToObject(row, [
    "id", ...LESSON_FIELDS, "gio_bat_dau", "gio_ket_thuc",
  ]));
  setLessonsCache(cacheKey, lessons);
  return lessons;
}

async function stats() {
  await initialize();
  const cachedStats = getCache(statsCache);
  if (cachedStats) return cachedStats;

  const result = await client.execute(`
    SELECT
      COUNT(*) AS total,
      COUNT(DISTINCT CASE WHEN TRIM(lop) != '' THEN lop END) AS lop,
      COUNT(DISTINCT CASE WHEN TRIM(giao_vien) != '' THEN giao_vien END) AS giao_vien,
      COUNT(DISTINCT CASE WHEN TRIM(ho_va_ten) != '' THEN ho_va_ten END) AS ho_va_ten
    FROM (
      SELECT ho_va_ten, lop, giao_vien FROM lessons
      UNION ALL
      SELECT manual_students.ho_va_ten, manual_students.lop, manual_lessons.giao_vien
      FROM manual_lessons JOIN manual_students ON manual_students.id = manual_lessons.student_id
      WHERE manual_students.owner_user_id IS NULL
    )
  `);
  const studentCount = await client.execute(`
    SELECT COUNT(DISTINCT value) AS total FROM (
      SELECT ho_va_ten AS value FROM lessons
      UNION
      SELECT ho_va_ten AS value FROM manual_students
      WHERE owner_user_id IS NULL
    ) WHERE TRIM(value) != ''
  `);
  statsCache = {
    value: {
      total: Number(result.rows[0].total),
      lop: Number(result.rows[0].lop),
      giao_vien: Number(result.rows[0].giao_vien),
      ho_va_ten: Number(studentCount.rows[0].total),
    },
    expiresAt: Date.now() + CACHE_TTL_MS,
  };
  return statsCache.value;
}

async function filters() {
  await initialize();
  const cachedFilters = getCache(filtersCache);
  if (cachedFilters) return cachedFilters;

  const columns = ["lop", "giao_vien", "ho_va_ten", "thu", "buoi", "mon_hoc"];
  const results = await client.batch(
    columns.map((column) => [
      `SELECT DISTINCT value FROM (
        SELECT ${column} AS value FROM lessons
        UNION
        SELECT ${column} AS value FROM manual_lessons
          JOIN manual_students ON manual_students.id = manual_lessons.student_id
          WHERE manual_students.owner_user_id IS NULL
        ${column === "ho_va_ten" ? "UNION SELECT ho_va_ten AS value FROM manual_students WHERE owner_user_id IS NULL" : ""}
      )
       WHERE TRIM(value) != ''
       ORDER BY value COLLATE NOCASE`,
    ]),
    "read"
  );
  const values = results.map((result) => result.rows.map((row) => row.value));
  const [lop, giao_vien, ho_va_ten, thu, buoi, mon_hoc] = values;
  filtersCache = {
    value: { lop, giao_vien, ho_va_ten, thu, buoi, mon_hoc },
    expiresAt: Date.now() + CACHE_TTL_MS,
  };
  return filtersCache.value;
}

async function addManualStudent({ ho_va_ten, lop, ownerUserId = null }) {
  await initialize();
  const result = await client.execute({
    sql: `INSERT INTO manual_students (ho_va_ten, lop, owner_user_id)
      VALUES (?, ?, ?)`,
    args: [ho_va_ten, lop, ownerUserId],
  });
  clearCache();
  return { id: Number(result.lastInsertRowid), ho_va_ten, lop };
}

async function getAdminStudentOverview() {
  await initialize();
  const result = await client.execute(`
    WITH lesson_totals AS (
      SELECT student_id, COUNT(*) AS total
      FROM manual_lessons
      GROUP BY student_id
    ),
    attendance_totals AS (
      SELECT student_id,
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present,
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent,
        SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late,
        SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused
      FROM student_attendance
      GROUP BY student_id
    )
    SELECT s.id, s.ho_va_ten, s.lop,
      COALESCE(l.total, 0) AS lessons,
      COALESCE(a.total, 0) AS attendance,
      COALESCE(a.present, 0) AS present,
      COALESCE(a.absent, 0) AS absent,
      COALESCE(a.late, 0) AS late,
      COALESCE(a.excused, 0) AS excused
    FROM manual_students s
    LEFT JOIN lesson_totals l ON l.student_id = s.id
    LEFT JOIN attendance_totals a ON a.student_id = s.id
    ORDER BY s.ho_va_ten COLLATE NOCASE, s.lop
  `);
  const students = result.rows.map((row) => ({
    id: Number(row.id),
    ho_va_ten: row.ho_va_ten,
    lop: row.lop,
    lessons: Number(row.lessons),
    attendance: Number(row.attendance),
    present: Number(row.present),
    absent: Number(row.absent),
    late: Number(row.late),
    excused: Number(row.excused),
  }));
  const summary = students.reduce((totals, student) => {
    totals.totalStudents += 1;
    totals.totalLessons += student.lessons;
    totals.totalAttendance += student.attendance;
    totals.present += student.present;
    totals.absent += student.absent;
    totals.late += student.late;
    totals.excused += student.excused;
    return totals;
  }, {
    totalStudents: 0,
    totalLessons: 0,
    totalAttendance: 0,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
  });
  return { summary, students };
}

async function getAdminStudentDetails(studentId) {
  await initialize();
  const studentResult = await client.execute({
    sql: "SELECT id, ho_va_ten, lop FROM manual_students WHERE id = ?",
    args: [studentId],
  });
  if (!studentResult.rows.length) return null;

  const student = studentResult.rows[0];
  const [lessonResult, attendanceResult] = await Promise.all([
    client.execute({
      sql: `SELECT thu, buoi, tiet, mon_hoc, phong_hoc, giao_vien, loai_tiet, ghi_chu,
          gio_bat_dau, gio_ket_thuc
        FROM manual_lessons WHERE student_id = ?
        ORDER BY thu, buoi, CAST(tiet AS INTEGER), gio_bat_dau`,
      args: [studentId],
    }),
    client.execute({
      sql: `SELECT session_date, session, status, note
        FROM student_attendance WHERE student_id = ?
        ORDER BY session_date DESC, session`,
      args: [studentId],
    }),
  ]);
  const report = buildAttendanceReport(student, attendanceResult.rows);
  return {
    ...report,
    student: { id: Number(student.id), ...report.student },
    lessons: lessonResult.rows.map((row) => rowToObject(row, [
      "thu", "buoi", "tiet", "mon_hoc", "phong_hoc", "giao_vien", "loai_tiet", "ghi_chu",
      "gio_bat_dau", "gio_ket_thuc",
    ])),
  };
}

async function createParentUser(username, passwordHash) {
  await initialize();
  const result = await client.execute({
    sql: "INSERT INTO parent_users (username, password_hash) VALUES (?, ?)",
    args: [username, passwordHash],
  });
  return { id: Number(result.lastInsertRowid), username };
}

async function getParentUserByUsername(username) {
  await initialize();
  const result = await client.execute({
    sql: "SELECT id, username, password_hash FROM parent_users WHERE username = ?",
    args: [username],
  });
  if (!result.rows.length) return null;
  return {
    id: Number(result.rows[0].id),
    username: result.rows[0].username,
    passwordHash: result.rows[0].password_hash,
  };
}

async function getParentUserById(userId) {
  await initialize();
  const result = await client.execute({
    sql: "SELECT id, username FROM parent_users WHERE id = ?",
    args: [userId],
  });
  if (!result.rows.length) return null;
  return { id: Number(result.rows[0].id), username: result.rows[0].username };
}

async function insertManualLessons(transaction, studentId, rows) {
  for (const row of rows) {
    await transaction.execute({
      sql: `INSERT INTO manual_lessons
        (student_id, thu, buoi, tiet, mon_hoc, phong_hoc, giao_vien, loai_tiet, ghi_chu,
          gio_bat_dau, gio_ket_thuc)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        studentId, row.thu, row.buoi, row.tiet,
        row.mon_hoc, row.phong_hoc, row.giao_vien, row.loai_tiet, row.ghi_chu,
        row.gio_bat_dau ?? "", row.gio_ket_thuc ?? "",
      ],
    });
  }
}

async function createParentStudent(userId, { ho_va_ten, lop }) {
  await initialize();
  const result = await client.execute({
    sql: `INSERT INTO manual_students (ho_va_ten, lop, owner_user_id)
      VALUES (?, ?, ?)`,
    args: [ho_va_ten, lop, userId],
  });
  clearCache();
  return { id: Number(result.lastInsertRowid), ho_va_ten, lop, lessons: [] };
}

async function listParentStudents(userId) {
  await initialize();
  const result = await client.execute({
    sql: `SELECT s.id, s.ho_va_ten, s.lop,
        l.id AS lesson_id, l.thu, l.buoi, l.tiet, l.mon_hoc,
        l.phong_hoc, l.giao_vien, l.loai_tiet, l.ghi_chu,
        l.gio_bat_dau, l.gio_ket_thuc
      FROM manual_students s
      LEFT JOIN manual_lessons l ON l.student_id = s.id
      WHERE s.owner_user_id = ?
      ORDER BY s.ho_va_ten COLLATE NOCASE, s.lop,
        l.thu, l.buoi, CAST(l.tiet AS INTEGER), l.tiet`,
    args: [userId],
  });
  const students = new Map();
  for (const row of result.rows) {
    if (!students.has(row.id)) {
      students.set(row.id, {
        id: Number(row.id),
        ho_va_ten: row.ho_va_ten,
        lop: row.lop,
        lessons: [],
      });
    }
    if (row.lesson_id != null) {
      students.get(row.id).lessons.push(rowToObject(row, [
        "thu", "buoi", "tiet", "mon_hoc", "phong_hoc", "giao_vien", "loai_tiet", "ghi_chu",
        "gio_bat_dau", "gio_ket_thuc",
      ]));
    }
  }
  return [...students.values()];
}

async function updateParentStudent(userId, studentId, { ho_va_ten, lop, lessons }) {
  await initialize();
  const transaction = await client.transaction("write");
  try {
    const result = await transaction.execute({
      sql: "SELECT id FROM manual_students WHERE id = ? AND owner_user_id = ?",
      args: [studentId, userId],
    });
    if (!result.rows.length) throw new Error("Không tìm thấy học sinh trong tài khoản này.");
    await transaction.execute({
      sql: "UPDATE manual_students SET ho_va_ten = ?, lop = ? WHERE id = ? AND owner_user_id = ?",
      args: [ho_va_ten, lop, studentId, userId],
    });
    await transaction.execute({
      sql: "DELETE FROM manual_lessons WHERE student_id = ?",
      args: [studentId],
    });
    await insertManualLessons(transaction, studentId, lessons);
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
  clearCache();
  return { id: studentId, ho_va_ten, lop, lessons };
}

async function removeParentStudent(userId, studentId) {
  await initialize();
  const transaction = await client.transaction("write");
  try {
    const result = await transaction.execute({
      sql: "SELECT id FROM manual_students WHERE id = ? AND owner_user_id = ?",
      args: [studentId, userId],
    });
    if (!result.rows.length) throw new Error("Không tìm thấy học sinh trong tài khoản này.");
    await transaction.execute({
      sql: "DELETE FROM student_attendance WHERE student_id = ?",
      args: [studentId],
    });
    await transaction.execute({
      sql: "DELETE FROM manual_lessons WHERE student_id = ?",
      args: [studentId],
    });
    await transaction.execute({
      sql: "DELETE FROM manual_students WHERE id = ? AND owner_user_id = ?",
      args: [studentId, userId],
    });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
  clearCache();
  return { removed: true };
}

async function addManualLessons(studentId, rows) {
  await initialize();
  const transaction = await client.transaction("write");
  try {
    const studentResult = await transaction.execute({
      sql: "SELECT ho_va_ten, lop FROM manual_students WHERE id = ?",
      args: [studentId],
    });
    if (!studentResult.rows.length) throw new Error("Không tìm thấy học sinh.");

    await insertManualLessons(transaction, studentId, rows);
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
  clearCache();
  return { added: rows.length };
}

async function getAttendanceForDate(sessionDate, session) {
  await initialize();
  const result = await client.execute({
    sql: `SELECT s.id AS student_id, s.ho_va_ten, s.lop, a.status, a.note
      FROM manual_students s
      LEFT JOIN student_attendance a
        ON a.student_id = s.id AND a.session_date = ? AND a.session = ?
      ORDER BY s.ho_va_ten COLLATE NOCASE, s.lop`,
    args: [sessionDate, session],
  });
  return result.rows.map((row) => ({
    studentId: Number(row.student_id),
    ho_va_ten: row.ho_va_ten,
    lop: row.lop,
    status: row.status || "",
    note: row.note || "",
  }));
}

async function saveAttendance(sessionDate, session, records) {
  await initialize();
  if (records.length) {
    const placeholders = records.map(() => "?").join(", ");
    const validStudents = await client.execute({
      sql: `SELECT id FROM manual_students WHERE id IN (${placeholders})`,
      args: records.map((record) => record.studentId),
    });
    if (validStudents.rows.length !== records.length) {
      throw new Error("Danh sách học sinh điểm danh không hợp lệ.");
    }
  }
  const transaction = await client.transaction("write");
  try {
    for (const record of records) {
      if (!record.status) {
        await transaction.execute({
          sql: "DELETE FROM student_attendance WHERE student_id = ? AND session_date = ? AND session = ?",
          args: [record.studentId, sessionDate, session],
        });
        continue;
      }
      await transaction.execute({
        sql: `INSERT INTO student_attendance (student_id, session_date, session, status, note, updated_at)
          VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(student_id, session_date, session) DO UPDATE SET
            status = excluded.status, note = excluded.note, updated_at = CURRENT_TIMESTAMP`,
        args: [record.studentId, sessionDate, session, record.status, record.note],
      });
    }
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
  return { saved: records.length };
}

async function getParentAttendanceForStudent(userId, studentId) {
  await initialize();
  const studentResult = await client.execute({
    sql: "SELECT id, ho_va_ten, lop FROM manual_students WHERE id = ? AND owner_user_id = ?",
    args: [studentId, userId],
  });
  if (!studentResult.rows.length) return null;
  const attendanceResult = await client.execute({
    sql: `SELECT session_date, session, status, note
      FROM student_attendance WHERE student_id = ?
      ORDER BY session_date DESC, session`,
    args: [studentId],
  });
  return buildAttendanceReport(studentResult.rows[0], attendanceResult.rows);
}

function buildAttendanceReport(student, attendanceRows) {
  const records = attendanceRows.map((row) => ({
    date: row.session_date,
    session: row.session,
    status: row.status,
    note: row.note,
  }));
  const totals = {
    total: records.length,
    present: records.filter((row) => row.status === "present").length,
    absent: records.filter((row) => row.status === "absent").length,
    late: records.filter((row) => row.status === "late").length,
    excused: records.filter((row) => row.status === "excused").length,
  };
  return {
    student: { ho_va_ten: student.ho_va_ten, lop: student.lop },
    totals,
    records,
  };
}

export {
  replaceAll, listLessons, filters, stats, dataStatus,
  addManualStudent, addManualLessons, getAdminStudentOverview, getAdminStudentDetails,
  createParentUser, getParentUserByUsername, getParentUserById,
  createParentStudent, listParentStudents, updateParentStudent, removeParentStudent,
  getAttendanceForDate, saveAttendance, getParentAttendanceForStudent,
};
