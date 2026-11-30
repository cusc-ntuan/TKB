import { renderTimetableView } from "./timetable-view.js";

const $ = (id) => document.getElementById(id);
const authPanel = $("parent-auth-panel");
const accountPanel = $("parent-account");
const addStudentPanel = $("parent-add-student-panel");
const authForm = $("parent-auth-form");
const studentsList = $("parent-students");
const authTabs = [...document.querySelectorAll("[data-parent-auth]")];
const STATUS_LABELS = {
  present: "Có mặt",
  absent: "Vắng",
  late: "Đi trễ",
  excused: "Vắng có phép",
};
let authMode = "register";
let parentStudents = [];

async function requestJSON(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    cache: "no-store",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Không thể hoàn tất yêu cầu.");
  return data;
}

function setStatus(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
  element.classList.toggle("success", Boolean(message) && !isError);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function attendanceReportMarkup(data) {
  const cards = [
    ["Đã điểm danh", data.totals.total],
    ["Có mặt", data.totals.present],
    ["Vắng", data.totals.absent],
    ["Đi trễ", data.totals.late],
    ["Vắng có phép", data.totals.excused],
  ];
  const summary = cards.map(([label, count]) => `
    <div class="parent-stat"><strong>${escapeHtml(count)}</strong><span>${escapeHtml(label)}</span></div>
  `).join("");
  const entries = data.records.length
    ? data.records.map((record) => `
      <tr>
        <td>${escapeHtml(new Date(`${record.date}T00:00:00`).toLocaleDateString("vi-VN"))}</td>
        <td>${escapeHtml(record.session)}</td>
        <td>${escapeHtml(STATUS_LABELS[record.status] || record.status)}</td>
        <td>${escapeHtml(record.note || "—")}</td>
      </tr>
    `).join("")
    : '<tr><td colspan="4" class="manage-muted">Chưa có buổi học được ghi nhận.</td></tr>';
  return `
    <div class="parent-stats">${summary}</div>
    <div class="parent-table-wrap">
      <table class="parent-table">
        <thead><tr><th>Ngày</th><th>Buổi</th><th>Trạng thái</th><th>Ghi chú</th></tr></thead>
        <tbody>${entries}</tbody>
      </table>
    </div>
  `;
}

function renderStudent(student) {
  const lessons = student.lessons || [];
  return `
    <article class="manage-card parent-student-card" data-student-id="${student.id}">
      <div class="parent-student-heading">
        <h3>${escapeHtml(student.ho_va_ten)} · ${escapeHtml(student.lop)}</h3>
        <button type="button" class="secondary-button" data-remove-student>Xóa hồ sơ</button>
      </div>
      <details class="parent-timetable-view">
        <summary>Tra cứu thời khóa biểu</summary>
        <div class="parent-timetable-content">
          <p class="manage-muted">Lịch hiển thị riêng cho ${escapeHtml(student.ho_va_ten)}.</p>
          <div class="parent-timetable-board" data-parent-timetable>
            ${renderTimetableView(lessons, {
              mode: "parent",
              view: "week",
              emptyMessage: "Chưa có lịch học.",
            })}
          </div>
        </div>
      </details>
      <form class="parent-student-form">
        <div class="manage-form-grid">
          <label>Họ và tên
            <input name="ho_va_ten" maxlength="120" required value="${escapeHtml(student.ho_va_ten)}" />
          </label>
          <label>Lớp
            <input name="lop" maxlength="40" required value="${escapeHtml(student.lop)}" />
          </label>
        </div>
        <button type="submit">Lưu hồ sơ</button>
      </form>
      <button type="button" class="secondary-button parent-attendance-button" data-view-attendance>Xem điểm danh</button>
      <section class="parent-student-report" data-student-report hidden aria-live="polite"></section>
    </article>
  `;
}

async function loadStudents() {
  parentStudents = await requestJSON("/api/parents/students");
  if (!parentStudents.length) {
    studentsList.innerHTML = '<p class="manage-muted">Chưa có hồ sơ học sinh. Thêm học sinh của gia đình để bắt đầu.</p>';
    return;
  }
  studentsList.innerHTML = parentStudents.map(renderStudent).join("");
}

async function showAccount(user) {
  $("parent-account-name").textContent = user.username;
  authPanel.hidden = true;
  accountPanel.hidden = false;
  addStudentPanel.hidden = false;
  setStatus($("parent-student-status"), "");
  try {
    await loadStudents();
  } catch (error) {
    studentsList.innerHTML = "";
    setStatus($("parent-dashboard-status"), error.message, true);
  }
}

function selectAuthMode(mode) {
  authMode = mode;
  authTabs.forEach((tab) => {
    const active = tab.dataset.parentAuth === mode;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  $("parent-auth-submit").textContent = mode === "register" ? "Tạo tài khoản" : "Đăng nhập";
  $("parent-password").autocomplete = mode === "register" ? "new-password" : "current-password";
  $("parent-auth-hint").textContent = mode === "register"
    ? "Từ 3–32 ký tự: chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang."
    : "Nhập tên đăng nhập và mật khẩu đã đăng ký.";
  setStatus($("parent-auth-status"), "");
}

authTabs.forEach((tab) => {
  tab.addEventListener("click", () => selectAuthMode(tab.dataset.parentAuth));
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("parent-auth-submit");
  button.disabled = true;
  setStatus($("parent-auth-status"), authMode === "register" ? "Đang tạo tài khoản..." : "Đang đăng nhập...");
  try {
    const formData = new FormData(authForm);
    const result = await requestJSON(`/api/parents/${authMode}`, {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(formData)),
    });
    authForm.reset();
    await showAccount(result.user);
  } catch (error) {
    setStatus($("parent-auth-status"), error.message, true);
  } finally {
    button.disabled = false;
  }
});

$("parent-logout").addEventListener("click", async () => {
  try {
    await requestJSON("/api/parents/logout", { method: "POST" });
    accountPanel.hidden = true;
    addStudentPanel.hidden = true;
    authPanel.hidden = false;
    selectAuthMode("login");
  } catch (error) {
    setStatus($("parent-dashboard-status"), error.message, true);
  }
});

$("parent-add-student-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  setStatus($("parent-student-status"), "Đang thêm hồ sơ...");
  try {
    const values = Object.fromEntries(new FormData(form));
    const result = await requestJSON("/api/parents/students", {
      method: "POST",
      body: JSON.stringify(values),
    });
    form.reset();
    await loadStudents();
    setStatus($("parent-student-status"), result.message);
  } catch (error) {
    setStatus($("parent-student-status"), error.message, true);
  } finally {
    button.disabled = false;
  }
});

studentsList.addEventListener("click", async (event) => {
  const card = event.target.closest("[data-student-id]");
  if (!card) return;
  const studentId = card.dataset.studentId;

  if (event.target.closest("[data-remove-student]")) {
    if (!window.confirm("Xóa hồ sơ học sinh, thời khóa biểu và điểm danh liên quan?")) return;
    try {
      const result = await requestJSON(`/api/parents/students/${studentId}`, { method: "DELETE" });
      card.remove();
      parentStudents = parentStudents.filter((student) => String(student.id) !== studentId);
      if (!studentsList.querySelector("[data-student-id]")) {
        studentsList.innerHTML = '<p class="manage-muted">Chưa có hồ sơ học sinh. Thêm học sinh của gia đình để bắt đầu.</p>';
      }
      setStatus($("parent-student-status"), result.message);
    } catch (error) {
      setStatus($("parent-dashboard-status"), error.message, true);
    }
    return;
  }
  if (event.target.closest("[data-view-attendance]")) {
    const report = card.querySelector("[data-student-report]");
    report.hidden = false;
    report.innerHTML = '<p class="manage-muted">Đang tải điểm danh...</p>';
    try {
      const data = await requestJSON(`/api/parents/students/${studentId}/attendance`);
      report.innerHTML = attendanceReportMarkup(data);
    } catch (error) {
      report.innerHTML = `<p class="manage-status error">${escapeHtml(error.message)}</p>`;
    }
  }
});

studentsList.addEventListener("submit", async (event) => {
  const form = event.target.closest(".parent-student-form");
  if (!form) return;
  event.preventDefault();
  const card = form.closest("[data-student-id]");
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  setStatus($("parent-student-status"), "Đang lưu hồ sơ...");
  try {
    const values = Object.fromEntries(new FormData(form));
    const student = parentStudents.find((item) => String(item.id) === card.dataset.studentId);
    if (!student) throw new Error("Không tìm thấy hồ sơ học sinh để cập nhật.");
    const result = await requestJSON(`/api/parents/students/${card.dataset.studentId}`, {
      method: "PUT",
      body: JSON.stringify({ ...values, lessons: student.lessons || [] }),
    });
    Object.assign(student, result.student);
    card.querySelector("h3").textContent = `${result.student.ho_va_ten} · ${result.student.lop}`;
    setStatus($("parent-student-status"), result.message);
  } catch (error) {
    setStatus($("parent-student-status"), error.message, true);
  } finally {
    button.disabled = false;
  }
});

async function initialize() {
  try {
    const session = await requestJSON("/api/parents/session");
    if (session.authenticated) await showAccount(session.user);
  } catch (error) {
    setStatus($("parent-auth-status"), error.message, true);
  }
}

initialize();
