const $ = (id) => document.getElementById(id);
const authPanel = $("parent-auth-panel");
const accountPanel = $("parent-account");
const addStudentPanel = $("parent-add-student-panel");
const authForm = $("parent-auth-form");
const studentsList = $("parent-students");
const authTabs = [...document.querySelectorAll("[data-parent-auth]")];
let authMode = "register";
let parentStudents = [];
const learnedLessonReports = new Map();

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

function currentMonth() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatLearnedDate(date) {
  const [year, month, day] = String(date).split("-");
  return /^\d{4}$/.test(year) && /^\d{2}$/.test(month) && /^\d{2}$/.test(day)
    ? `${day}/${month}/${year}`
    : String(date ?? "—");
}

function formatLearnedPeriod(period) {
  const value = String(period ?? "");
  return /^tiết(?:\s|$)/i.test(value) ? value : `Tiết ${value}`;
}

function learnedLessonReportMarkup(learnedLessons, studentId, month = currentMonth()) {
  const monthlyLessons = learnedLessons
    .filter((record) => record.date.startsWith(month))
    .reduce((groups, record) => {
      const key = `${record.subject}\u0000${record.teacher}`;
      const group = groups.get(key) || { subject: record.subject, teacher: record.teacher, lessons: [] };
      group.lessons.push(record);
      groups.set(key, group);
      return groups;
    }, new Map());
  const monthlyGroups = [...monthlyLessons.values()]
    .sort((left, right) => left.subject.localeCompare(right.subject, "vi")
      || left.teacher.localeCompare(right.teacher, "vi"));
  const monthlyRows = monthlyGroups.map((group, index) => {
    const detailsId = `learned-details-${studentId}-${index}`;
    const details = group.lessons.map((lesson) => `
      <li>
        <time datetime="${escapeHtml(lesson.date)}">${escapeHtml(formatLearnedDate(lesson.date))}</time>
        <span>${escapeHtml(lesson.session)}</span>
        <span>${escapeHtml(formatLearnedPeriod(lesson.period))}</span>
      </li>
    `).join("");
    return `
      <tr class="parent-learned-summary-row" data-learned-group>
        <td>
          <button type="button" class="parent-learned-toggle" data-learned-toggle
              aria-expanded="false" aria-controls="${detailsId}"
              aria-label="${escapeHtml(`Xem chi tiết các buổi học môn ${group.subject}`)}">
            <span class="parent-learned-expand-icon" aria-hidden="true">›</span>${escapeHtml(group.subject)}
          </button>
        </td>
        <td>${escapeHtml(group.teacher || "—")}</td>
        <td>${group.lessons.length}</td>
      </tr>
      <tr id="${detailsId}" class="parent-learned-details-row" hidden>
        <td colspan="3">
          <ul class="parent-learned-detail-list">${details}</ul>
        </td>
      </tr>
    `;
  }).join("");
  const monthlyTotal = monthlyGroups.reduce((total, group) => total + group.lessons.length, 0);
  return `
    <section class="parent-monthly-learned">
      <div class="parent-monthly-heading">
        <h4>Thống kê tiết đã học</h4>
        <label>Tháng
          <input type="month" data-learned-month value="${escapeHtml(month)}" required />
        </label>
      </div>
      <p class="manage-muted">Tổng cộng: <strong>${monthlyTotal}</strong> tiết đã học.</p>
      <div class="parent-table-wrap">
        <table class="parent-table">
          <thead><tr><th>Môn học</th><th>Giáo viên</th><th>Số tiết</th></tr></thead>
          <tbody>${monthlyRows || '<tr><td colspan="3" class="manage-muted">Chưa có tiết đã học trong tháng này.</td></tr>'}</tbody>
        </table>
      </div>
    </section>
  `;
}

function renderStudent(student) {
  return `
    <article class="manage-card parent-student-card" data-student-id="${student.id}">
      <div class="parent-student-heading">
        <h3>${escapeHtml(student.ho_va_ten)} · ${escapeHtml(student.lop)}</h3>
        <div class="parent-student-actions">
          <button type="button" class="secondary-button" data-edit-student>Cập nhật</button>
          <button type="button" class="secondary-button" data-remove-student>Xóa hồ sơ</button>
          <button type="button" class="secondary-button parent-learned-button" data-view-learned>Xem thống kê tiết đã học</button>
        </div>
      </div>
      <dialog class="parent-student-edit-dialog" data-edit-student-dialog aria-labelledby="parent-student-edit-title-${student.id}">
        <form class="parent-student-edit-form" data-edit-student-form>
          <h3 id="parent-student-edit-title-${student.id}">Cập nhật hồ sơ học sinh</h3>
          <label>Họ và tên
            <input name="ho_va_ten" maxlength="120" required value="${escapeHtml(student.ho_va_ten)}" />
          </label>
          <label>Lớp
            <input name="lop" maxlength="40" required value="${escapeHtml(student.lop)}" />
          </label>
          <p class="manage-status" data-edit-student-status role="status" aria-live="polite"></p>
          <div class="parent-student-edit-actions">
            <button type="button" class="secondary-button" data-cancel-student-edit>Hủy</button>
            <button type="submit">Lưu thay đổi</button>
          </div>
        </form>
      </dialog>
      <section class="parent-student-report" data-student-report hidden aria-live="polite"></section>
    </article>
  `;
}

async function loadStudents() {
  parentStudents = await requestJSON("/api/parents/students");
  $("parent-student-count").textContent = `${parentStudents.length} học sinh`;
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
  $("parent-auth-form-title").textContent = mode === "register" ? "Tạo tài khoản phụ huynh" : "Đăng nhập";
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
  const learnedGroupRow = event.target.closest("[data-learned-group]");
  if (learnedGroupRow) {
    const toggle = learnedGroupRow.querySelector("[data-learned-toggle]");
    const details = document.getElementById(toggle.getAttribute("aria-controls"));
    if (details) {
      const expanded = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(expanded));
      details.hidden = !expanded;
    }
    return;
  }

  const card = event.target.closest("[data-student-id]");
  if (!card) return;
  const studentId = card.dataset.studentId;

  if (event.target.closest("[data-edit-student]")) {
    card.querySelector("[data-edit-student-dialog]").showModal();
    return;
  }
  if (event.target.closest("[data-cancel-student-edit]")) {
    card.querySelector("[data-edit-student-dialog]").close();
    return;
  }
  if (event.target.closest("[data-remove-student]")) {
    if (!window.confirm("Xóa hồ sơ học sinh, thời khóa biểu và các tiết đã xác nhận?")) return;
    try {
      const result = await requestJSON(`/api/parents/students/${studentId}`, { method: "DELETE" });
      card.remove();
      parentStudents = parentStudents.filter((student) => String(student.id) !== studentId);
      $("parent-student-count").textContent = `${parentStudents.length} học sinh`;
      if (!studentsList.querySelector("[data-student-id]")) {
        studentsList.innerHTML = '<p class="manage-muted">Chưa có hồ sơ học sinh. Thêm học sinh của gia đình để bắt đầu.</p>';
      }
      setStatus($("parent-student-status"), result.message);
    } catch (error) {
      setStatus($("parent-dashboard-status"), error.message, true);
    }
    return;
  }
  if (event.target.closest("[data-view-learned]")) {
    const report = card.querySelector("[data-student-report]");
    report.hidden = false;
    report.innerHTML = '<p class="manage-muted">Đang tải thống kê tiết đã học...</p>';
    try {
      const { learnedLessons } = await requestJSON(
        `/api/parents/students/${studentId}/learned-lessons`
      );
      learnedLessonReports.set(studentId, learnedLessons);
      report.innerHTML = learnedLessonReportMarkup(learnedLessons, studentId);
    } catch (error) {
      report.innerHTML = `<p class="manage-status error">${escapeHtml(error.message)}</p>`;
    }
  }
});

studentsList.addEventListener("change", (event) => {
  const monthInput = event.target.closest("[data-learned-month]");
  if (!monthInput) return;
  const card = monthInput.closest("[data-student-id]");
  const learnedLessons = learnedLessonReports.get(card.dataset.studentId);
  if (!learnedLessons) return;
  card.querySelector("[data-student-report]").innerHTML =
    learnedLessonReportMarkup(learnedLessons, card.dataset.studentId, monthInput.value);
});

studentsList.addEventListener("submit", async (event) => {
  const form = event.target.closest("[data-edit-student-form]");
  if (!form) return;
  event.preventDefault();
  const card = form.closest("[data-student-id]");
  const button = form.querySelector('button[type="submit"]');
  const status = form.querySelector("[data-edit-student-status]");
  button.disabled = true;
  setStatus(status, "Đang lưu hồ sơ...");
  try {
    const values = Object.fromEntries(new FormData(form));
    const student = parentStudents.find((item) => String(item.id) === card.dataset.studentId);
    if (!student) throw new Error("Không tìm thấy hồ sơ học sinh để cập nhật.");
    const result = await requestJSON(`/api/parents/students/${card.dataset.studentId}`, {
      method: "PUT",
      body: JSON.stringify({ ...values, lessons: student.lessons || [] }),
    });
    Object.assign(student, result.student);
    card.querySelector(".parent-student-heading h3").textContent =
      `${result.student.ho_va_ten} · ${result.student.lop}`;
    card.querySelector("[data-edit-student-dialog]").close();
    setStatus($("parent-dashboard-status"), result.message);
  } catch (error) {
    setStatus(status, error.message, true);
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
