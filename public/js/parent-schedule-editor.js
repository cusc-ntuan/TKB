import { subjectTheme } from "./timetable-view.js";

const DAYS = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];
const SESSIONS = ["Sáng", "Chiều", "Tối"];
const PERIODS = Array.from({ length: 5 }, (_value, index) => String(index + 1));
const EDITABLE_PERIODS = Array.from({ length: 12 }, (_value, index) => String(index + 1));
const COMMON_SUBJECTS = [
  "Toán", "Ngữ văn", "Tiếng Anh", "Vật lý", "Hóa học", "Sinh học",
  "Lịch sử", "Địa lý", "Tin học", "Công nghệ", "GDCD", "Khoa học tự nhiên",
];
const TIME_24H_PATTERN = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
let nextLessonId = 0;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function optionList(values, selected = "") {
  return values.map((value) =>
    `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}>${escapeHtml(value)}</option>`
  ).join("");
}

function normalizePeriod(value) {
  const number = String(value ?? "").match(/\d+/)?.[0];
  return number ? String(Number.parseInt(number, 10)) : String(value || "1");
}

function normalizeDay(value) {
  return value === "CN" ? "Chủ nhật" : value;
}

function makeDraftLesson(lesson = {}) {
  const session = lesson.buoi || "Sáng";
  return {
    id: String(++nextLessonId),
    thu: lesson.thu || DAYS[0],
    buoi: session,
    tiet: session === "Tối" ? "1" : String(lesson.tiet || "1"),
    mon_hoc: lesson.mon_hoc || "",
    giao_vien: lesson.giao_vien || "",
    phong_hoc: lesson.phong_hoc || "",
    gio_bat_dau: lesson.gio_bat_dau || "",
    gio_ket_thuc: lesson.gio_ket_thuc || "",
    loai_tiet: lesson.loai_tiet || "Học thêm",
    ghi_chu: lesson.ghi_chu || "",
  };
}

function quickAddMarkup() {
  const dayLabels = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
  return `
    <details class="parent-quick-add" aria-label="Thêm nhanh thời khóa biểu">
      <summary class="parent-quick-heading">
        <div>
          <h5>Thêm nhanh buổi học</h5>
          <p>Chọn một hoặc nhiều ngày có cùng môn và khung giờ.</p>
        </div>
      </summary>
      <div class="parent-quick-content">
        <div class="parent-quick-grid">
          <label>Môn học<input data-quick-subject maxlength="100" placeholder="Ví dụ: Toán" /></label>
          <fieldset class="parent-day-picker">
            <legend>Ngày học</legend>
            <div class="parent-day-options" role="group" aria-label="Chọn ngày học">
              ${DAYS.map((day, index) => `
                <label><input type="checkbox" data-quick-day value="${escapeHtml(day)}" aria-label="${escapeHtml(day)}" /><span>${dayLabels[index]}</span></label>
              `).join("")}
            </div>
          </fieldset>
          <label>Buổi<select data-quick-session>${optionList(SESSIONS, "Tối")}</select></label>
          <label data-quick-period hidden>Tiết<select data-quick-period-select>${optionList(EDITABLE_PERIODS, "1")}</select></label>
          <div class="parent-quick-times" data-quick-times>
            <label>Giờ bắt đầu<input type="text" inputmode="text" placeholder="HH:mm" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxlength="5" title="Nhập giờ theo định dạng 24 giờ, ví dụ 18:30" data-quick-start /></label>
            <label>Giờ kết thúc<input type="text" inputmode="text" placeholder="HH:mm" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxlength="5" title="Nhập giờ theo định dạng 24 giờ, ví dụ 19:30" data-quick-end /></label>
          </div>
          <details class="parent-quick-extra">
            <summary>Thêm giáo viên hoặc phòng học (không bắt buộc)</summary>
            <div class="manage-form-grid">
              <label>Giáo viên<input data-quick-teacher maxlength="120" /></label>
              <label>Phòng học<input data-quick-room maxlength="80" /></label>
            </div>
          </details>
        </div>
        <div class="parent-quick-actions">
          <button type="button" data-quick-add>Thêm buổi đã chọn</button>
          <p class="manage-status" data-quick-status role="status" aria-live="polite"></p>
        </div>
      </div>
    </details>
  `;
}

function lessonCardMarkup(lesson, selectedId) {
  const theme = subjectTheme(lesson.mon_hoc);
  const time = lesson.buoi === "Tối"
    ? [lesson.gio_bat_dau, lesson.gio_ket_thuc].filter(Boolean).join("–") || "Cần nhập giờ"
    : `Tiết ${normalizePeriod(lesson.tiet)}`;
  const metadata = [lesson.giao_vien, lesson.phong_hoc].filter(Boolean).join(" · ");
  const selected = lesson.id === selectedId;
  return `<article class="parent-editor-lesson${selected ? " selected" : ""}"
    style="--subject-color:${theme.color};--subject-soft:${theme.soft}"
    draggable="true"
    data-editor-lesson="${escapeHtml(lesson.id)}">
      <div class="parent-editor-lesson-heading">
        <button type="button" class="parent-editor-lesson-select" data-select-lesson
          aria-pressed="${selected}" aria-label="Chọn tiết ${escapeHtml(lesson.mon_hoc)}">
          <strong>${escapeHtml(lesson.mon_hoc)}</strong>
        </button>
        <div class="parent-editor-lesson-actions" aria-label="Thao tác tiết học">
          <span class="parent-editor-drag-handle" role="img" aria-label="Kéo để di chuyển tiết" title="Kéo để di chuyển tiết">⠿</span>
          <button type="button" class="parent-editor-lesson-action" data-lesson-action="update" aria-label="Cập nhật tiết học" title="Cập nhật" draggable="false">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>
          </button>
          <button type="button" class="parent-editor-lesson-action" data-lesson-action="copy" aria-label="Sao chép tiết học" title="Sao chép" draggable="false">
            <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>
          </button>
          <button type="button" class="parent-editor-lesson-action danger" data-lesson-action="delete" aria-label="Xóa tiết học" title="Xóa" draggable="false">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg>
          </button>
        </div>
      </div>
      <small>${escapeHtml(time)}</small>
      ${metadata ? `<small>${escapeHtml(metadata)}</small>` : ""}
    </article>`;
}

function schoolLessonCardMarkup(lesson) {
  const theme = subjectTheme(lesson.mon_hoc);
  const time = lesson.buoi === "Tối"
    ? [lesson.gio_bat_dau, lesson.gio_ket_thuc].filter(Boolean).join("–") || "Buổi tối"
    : `Tiết ${normalizePeriod(lesson.tiet)}`;
  const metadata = [lesson.giao_vien, lesson.phong_hoc].filter(Boolean).join(" · ");
  return `<article class="parent-editor-lesson parent-editor-school-lesson"
    style="--subject-color:${theme.color};--subject-soft:${theme.soft}"
    aria-label="${escapeHtml(`${lesson.mon_hoc}, ${normalizeDay(lesson.thu)}, buổi ${lesson.buoi}, ${time}. Thời khóa biểu trường, chỉ xem.`)}">
      <span class="parent-editor-school-source" role="img" aria-label="Thời khóa biểu trường, chỉ xem" title="Thời khóa biểu trường, chỉ xem">⛔</span>
      <strong>${escapeHtml(lesson.mon_hoc)}</strong>
      <small>${escapeHtml(time)}</small>
      ${metadata ? `<small>${escapeHtml(metadata)}</small>` : ""}
    </article>`;
}

function dropCellMarkup(day, session, period, personalLessons, schoolLessons, selectedId) {
  const schoolCards = schoolLessons.map(schoolLessonCardMarkup).join("");
  const personalCards = personalLessons.map((lesson) => lessonCardMarkup(lesson, selectedId)).join("");
  const cards = `${schoolCards}${personalCards}`;
  return `<td data-editor-drop data-day="${escapeHtml(day)}" data-session="${escapeHtml(session)}" data-period="${escapeHtml(period)}">
    ${cards || '<span class="parent-editor-drop-hint">Thả tiết vào đây</span>'}
  </td>`;
}

function slotKey(day, session, period) {
  return `${normalizeDay(day)}\u0000${session}\u0000${normalizePeriod(period)}`;
}

function groupLessonsBySlot(lessons) {
  const grouped = new Map();
  for (const lesson of lessons) {
    const key = slotKey(lesson.thu, lesson.buoi, lesson.tiet);
    const slot = grouped.get(key);
    if (slot) slot.push(lesson);
    else grouped.set(key, [lesson]);
  }
  return grouped;
}

function editorBoardMarkup(lessons, selectedId, schoolLessons) {
  const subjects = [...new Set([
    ...COMMON_SUBJECTS,
    ...lessons.map((lesson) => lesson.mon_hoc.trim()).filter(Boolean),
    ...schoolLessons.map((lesson) => lesson.mon_hoc.trim()).filter(Boolean),
  ])].sort((a, b) => a.localeCompare(b, "vi"));
  const personalSlots = groupLessonsBySlot(lessons);
  const schoolSlots = groupLessonsBySlot(schoolLessons);
  const periodsBySession = new Map(
    ["Sáng", "Chiều"].map((session) => [session, new Set(PERIODS)])
  );
  for (const lesson of [...lessons, ...schoolLessons]) {
    periodsBySession.get(lesson.buoi)?.add(normalizePeriod(lesson.tiet));
  }
  const periodsForSession = (session) => [...(periodsBySession.get(session) || [])].sort((a, b) => {
    const first = Number.parseInt(a, 10);
    const second = Number.parseInt(b, 10);
    return (Number.isNaN(first) ? 99 : first) - (Number.isNaN(second) ? 99 : second);
  });
  const rows = [];
  for (const session of ["Sáng", "Chiều"]) {
    if (session === "Chiều") {
      rows.push('<tr class="parent-editor-lunch"><th colspan="8">Nghỉ trưa · 11:30–12:50</th></tr>');
    }
    for (const period of periodsForSession(session)) {
      const cells = DAYS.map((day) => dropCellMarkup(
        day,
        session,
        period,
        personalSlots.get(slotKey(day, session, period)) || [],
        schoolSlots.get(slotKey(day, session, period)) || [],
        selectedId
      )).join("");
      rows.push(`<tr><th scope="row">Buổi ${session}<small>Tiết ${period}</small></th>${cells}</tr>`);
    }
  }
  rows.push(`<tr><th scope="row">Buổi tối<small>Một khung giờ</small></th>${DAYS.map((day) => dropCellMarkup(
    day,
    "Tối",
    "1",
    personalSlots.get(slotKey(day, "Tối", "1")) || [],
    schoolSlots.get(slotKey(day, "Tối", "1")) || [],
    selectedId
  )).join("")}</tr>`);

  return `
    <div class="parent-editor-board-heading">
      <div><h4>Thời khóa biểu tổng hợp</h4><p>Tiết trường chỉ xem; tiết cá nhân có thể cập nhật, sao chép, xóa hoặc kéo.</p></div>
      <span>Thay đổi chỉ được lưu khi bấm “Lưu thời khóa biểu”.</span>
    </div>
    <div class="parent-editor-schedule-legend" aria-label="Chú thích thời khóa biểu">
      <span class="school" role="img" aria-label="Thời khóa biểu trường, chỉ xem" title="Thời khóa biểu trường, chỉ xem">⛔</span>
      <span class="personal"><strong aria-hidden="true">⠿</strong> Cá nhân · có thể kéo</span>
    </div>
    <div class="parent-editor-subject-palette" role="group" aria-label="Danh sách môn học">
      <strong>Môn học</strong>
      <span class="parent-editor-subject-hint">Kéo môn vào ô lịch để thêm tiết</span>
      <div class="parent-editor-subject-list" role="list">
        ${subjects.map((subject) => {
          const theme = subjectTheme(subject);
          return `
            <span draggable="true" role="listitem" data-editor-subject="${escapeHtml(subject)}"
              style="--subject-color:${theme.color};--subject-soft:${theme.soft};border-color:${theme.color};color:${theme.color}"
              title="Kéo ${escapeHtml(subject)} vào ô thời khóa biểu">${escapeHtml(subject)}</span>
          `;
        }).join("")}
      </div>
    </div>
    <div class="parent-editor-board-scroll">
      <table class="parent-editor-table" aria-label="Thời khóa biểu tổng hợp">
        <thead><tr><th scope="col">Buổi / tiết</th>${DAYS.map((day) => `<th scope="col">${escapeHtml(day)}</th>`).join("")}</tr></thead>
        <tbody>${rows.join("")}</tbody>
      </table>
    </div>
  `;
}

function lessonDialogMarkup() {
  return `
    <dialog class="parent-lesson-dialog" data-lesson-dialog aria-labelledby="edit-lesson-title">
      <form data-edit-lesson-form>
        <h2 id="edit-lesson-title">Cập nhật tiết học</h2>
        <div class="parent-lesson-edit-grid">
          <label>Thứ<select name="thu" required>${optionList(DAYS, DAYS[0])}</select></label>
          <label>Buổi<select name="buoi" required>${optionList(SESSIONS, "Sáng")}</select></label>
          <label data-edit-period>Tiết<select name="tiet" required>${optionList(EDITABLE_PERIODS, "1")}</select></label>
          <label class="parent-lesson-edit-subject">Môn học<input name="mon_hoc" maxlength="100" required /></label>
          <div class="parent-evening-times" data-edit-times hidden>
            <label>Giờ bắt đầu<input name="gio_bat_dau" type="text" inputmode="text" placeholder="HH:mm" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxlength="5" title="Nhập giờ theo định dạng 24 giờ, ví dụ 18:30" /></label>
            <label>Giờ kết thúc<input name="gio_ket_thuc" type="text" inputmode="text" placeholder="HH:mm" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxlength="5" title="Nhập giờ theo định dạng 24 giờ, ví dụ 19:30" /></label>
          </div>
          <label>Giáo viên (không bắt buộc)<input name="giao_vien" maxlength="120" /></label>
          <label>Phòng học (không bắt buộc)<input name="phong_hoc" maxlength="80" /></label>
        </div>
        <div class="parent-editor-dialog-actions">
          <button type="button" class="secondary-button" data-cancel-edit>Hủy</button>
          <button type="submit">Cập nhật tiết</button>
        </div>
      </form>
    </dialog>
  `;
}

function renderStudentForm() {
  return `
    <form class="manage-card parent-student-form" data-parent-schedule-form>
      <div class="parent-personal-schedule-heading">
        <h3>Chỉnh sửa thời khóa biểu cá nhân</h3>
        <span>Thời khóa biểu trường trong bảng dưới đây chỉ xem.</span>
      </div>
      ${quickAddMarkup()}
      <p class="manage-status" data-school-timetable-status role="status" aria-live="polite"></p>
      <div class="parent-editor-board" data-parent-editor-board></div>
      <button type="submit" data-save-schedule>Lưu thời khóa biểu</button>
    </form>
    ${lessonDialogMarkup()}
  `;
}

async function requestJSON(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    cache: "no-store",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(response.ok
      ? "Phản hồi từ máy chủ không hợp lệ."
      : `Máy chủ trả về lỗi ${response.status}.`);
  }
  if (!response.ok) throw new Error(data.error || "Không thể hoàn tất yêu cầu.");
  return data;
}

function setStatus(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
  element.classList.toggle("success", Boolean(message) && !isError);
}

function setFormDirty(form, status, dirty = true) {
  const wasDirty = form.dataset.dirty === "true";
  form.dataset.dirty = String(dirty);
  const saveButton = form.querySelector("[data-save-schedule]");
  if (saveButton) saveButton.textContent = dirty ? "Lưu thay đổi" : "Lưu thời khóa biểu";
  if (dirty && !wasDirty) {
    setStatus(status, "Có thay đổi chưa lưu. Bấm “Lưu thay đổi” để hoàn tất.");
  }
}

function updateSelectedLesson(form, selectedId) {
  form.querySelectorAll("[data-editor-lesson]").forEach((card) => {
    const active = card.dataset.editorLesson === selectedId;
    card.classList.toggle("selected", active);
    card.querySelector("[data-select-lesson]").setAttribute("aria-pressed", String(active));
  });
}

function renderEditorBoard(form, lessons, selectedId, schoolLessons) {
  form.querySelector("[data-parent-editor-board]").innerHTML = editorBoardMarkup(lessons, selectedId, schoolLessons);
  updateSelectedLesson(form, selectedId);
}

function syncLessonDialog(dialog, clearTimes = false) {
  const form = dialog.querySelector("[data-edit-lesson-form]");
  const isEvening = form.elements.buoi.value === "Tối";
  const periodField = form.querySelector("[data-edit-period]");
  const periodSelect = form.elements.tiet;
  const timeFields = form.querySelector("[data-edit-times]");
  periodField.hidden = isEvening;
  periodSelect.required = !isEvening;
  if (isEvening) periodSelect.value = "1";
  timeFields.hidden = !isEvening;
  for (const input of timeFields.querySelectorAll("input")) {
    input.required = isEvening;
    if (clearTimes && !isEvening) input.value = "";
  }
}

function openLessonDialog(editor, lesson) {
  const dialog = editor.querySelector("[data-lesson-dialog]");
  const form = dialog.querySelector("[data-edit-lesson-form]");
  form.dataset.lessonId = lesson.id;
  for (const field of ["thu", "buoi", "tiet", "mon_hoc", "gio_bat_dau", "gio_ket_thuc", "giao_vien", "phong_hoc"]) {
    form.elements[field].value = lesson[field] || "";
  }
  syncLessonDialog(dialog);
  dialog.showModal();
  form.elements.mon_hoc.focus();
}

function addQuickLessons(form, lessons, onChange) {
  const quickAdd = form.querySelector(".parent-quick-add");
  const quickStatus = quickAdd.querySelector("[data-quick-status]");
  const subjectInput = quickAdd.querySelector("[data-quick-subject]");
  const subject = subjectInput.value.trim();
  const days = [...quickAdd.querySelectorAll("[data-quick-day]:checked")].map((input) => input.value);
  const session = quickAdd.querySelector("[data-quick-session]").value;
  const isEvening = session === "Tối";
  const start = quickAdd.querySelector("[data-quick-start]").value;
  const end = quickAdd.querySelector("[data-quick-end]").value;
  if (!subject) {
    setStatus(quickStatus, "Nhập tên môn học trước khi thêm.", true);
    subjectInput.focus();
    return 0;
  }
  if (!days.length) {
    setStatus(quickStatus, "Chọn ít nhất một ngày học.", true);
    quickAdd.querySelector("[data-quick-day]").focus();
    return 0;
  }
  if (isEvening && (!TIME_24H_PATTERN.test(start) || !TIME_24H_PATTERN.test(end) || start >= end)) {
    setStatus(quickStatus, "Nhập giờ theo định dạng 24 giờ HH:mm; giờ kết thúc phải sau giờ bắt đầu.", true);
    quickAdd.querySelector(!TIME_24H_PATTERN.test(start) ? "[data-quick-start]" : "[data-quick-end]").focus();
    return 0;
  }

  const base = {
    buoi: session,
    tiet: isEvening ? "1" : quickAdd.querySelector("[data-quick-period-select]").value,
    mon_hoc: subject,
    gio_bat_dau: isEvening ? start : "",
    gio_ket_thuc: isEvening ? end : "",
    giao_vien: quickAdd.querySelector("[data-quick-teacher]").value.trim(),
    phong_hoc: quickAdd.querySelector("[data-quick-room]").value.trim(),
    loai_tiet: "Học thêm",
    ghi_chu: "",
  };
  let added = 0;
  let skipped = 0;
  for (const day of days) {
    const candidate = { ...base, thu: day };
    const duplicate = lessons.some((lesson) =>
      ["thu", "buoi", "tiet", "mon_hoc", "giao_vien", "phong_hoc", "gio_bat_dau", "gio_ket_thuc"]
        .every((field) => String(lesson[field] || "").trim() === String(candidate[field] || "").trim())
    );
    if (duplicate) {
      skipped += 1;
      continue;
    }
    lessons.push(makeDraftLesson(candidate));
    added += 1;
  }
  if (added) {
    onChange();
    subjectInput.value = "";
    quickAdd.querySelectorAll("[data-quick-day]").forEach((input) => { input.checked = false; });
    subjectInput.focus();
  }
  setStatus(quickStatus, added
    ? `Đã thêm ${added} buổi${skipped ? `, bỏ qua ${skipped} buổi trùng` : ""}. Nhấn “Lưu thời khóa biểu” để hoàn tất.`
    : "Các ngày đã chọn đều có lịch này.");
  return added;
}

function schedulePayload(lessons) {
  return lessons.map(({ id: _id, ...lesson }) => lesson);
}

async function initializeEditor(root) {
  if (!root || root.dataset.editorInitialized) return;
  root.dataset.editorInitialized = "true";
  const loginPrompt = root.querySelector("#parent-schedule-login");
  const content = root.querySelector("#parent-schedule-editor-content");
  const status = root.querySelector("#parent-schedule-status");
  let authenticated;
  try {
    const session = await requestJSON("/api/parents/session");
    authenticated = session.authenticated;
  } catch (error) {
    setStatus(status, error.message, true);
    return;
  }
  loginPrompt.hidden = authenticated;
  content.hidden = !authenticated;
  if (!authenticated) return;

  let students;
  try {
    students = await requestJSON("/api/parents/students");
  } catch (error) {
    setStatus(status, error.message, true);
    return;
  }
  if (!students.length) {
    content.innerHTML = '<p class="manage-muted">Chưa có hồ sơ học sinh. <a href="/parents">Thêm học sinh trong mục quản lý tài khoản</a> trước khi tạo thời khóa biểu.</p>';
    return;
  }

  content.innerHTML = `
    <label class="parent-home-student-select">
      <span class="parent-home-select-copy"><strong>Học sinh</strong><small>Chọn hồ sơ cần cập nhật</small></span>
      <select data-parent-student-select>${students.map((student) => `<option value="${escapeHtml(student.id)}">${escapeHtml(student.ho_va_ten)} · ${escapeHtml(student.lop)}</option>`).join("")}</select>
    </label>
    <div data-parent-student-editor></div>
  `;
  const studentSelect = content.querySelector("[data-parent-student-select]");
  const editor = content.querySelector("[data-parent-student-editor]");
  const selectedStudent = () => students.find((student) => String(student.id) === studentSelect.value);
  let activeStudentId = studentSelect.value;
  let draftLessons = [];
  let selectedLessonId = "";
  let draggedLessonId = "";
  let draggedSubject = "";
  let pendingPaletteLessonId = "";
  let schoolLessons = [];
  let schoolScheduleRequestId = 0;

  const currentForm = () => editor.querySelector("[data-parent-schedule-form]");
  const loadSchoolTimetable = async (student) => {
    const requestId = ++schoolScheduleRequestId;
    const schoolStatus = currentForm().querySelector("[data-school-timetable-status]");
    const studentName = String(student.ho_va_ten || "").trim();
    schoolLessons = [];
    setStatus(schoolStatus, "Đang tải thời khóa biểu trường...");
    renderEditorBoard(currentForm(), draftLessons, selectedLessonId, schoolLessons);
    if (!studentName) {
      setStatus(schoolStatus, "Chưa có thông tin học sinh để tải thời khóa biểu trường.", true);
      return;
    }

    try {
      const lessons = await requestJSON(`/api/lessons?ho_va_ten=${encodeURIComponent(studentName)}`);
      if (requestId !== schoolScheduleRequestId) return;
      schoolLessons = lessons;
      renderEditorBoard(currentForm(), draftLessons, selectedLessonId, schoolLessons);
      setStatus(schoolStatus, lessons.length
        ? ""
        : `Không tìm thấy thời khóa biểu trường của ${studentName}.`);
    } catch (error) {
      if (requestId !== schoolScheduleRequestId) return;
      setStatus(schoolStatus, error.message, true);
    }
  };
  const discardPendingPaletteLesson = () => {
    if (!pendingPaletteLessonId) return;
    draftLessons = draftLessons.filter((lesson) => lesson.id !== pendingPaletteLessonId);
    if (selectedLessonId === pendingPaletteLessonId) selectedLessonId = "";
    pendingPaletteLessonId = "";
    renderEditorBoard(currentForm(), draftLessons, selectedLessonId, schoolLessons);
    setStatus(status, "Đã hủy thêm tiết học.");
  };
  const renderSelectedStudent = () => {
    const student = selectedStudent();
    editor.innerHTML = renderStudentForm();
    draftLessons = (student.lessons || []).map(makeDraftLesson);
    selectedLessonId = "";
    schoolLessons = [];
    renderEditorBoard(currentForm(), draftLessons, selectedLessonId, schoolLessons);
    editor.querySelector("[data-lesson-dialog]").addEventListener("cancel", discardPendingPaletteLesson);
    setStatus(status, "");
    loadSchoolTimetable(student);
  };
  const markChanged = () => {
    const form = currentForm();
    setFormDirty(form, status);
    renderEditorBoard(form, draftLessons, selectedLessonId, schoolLessons);
  };
  renderSelectedStudent();

  content.addEventListener("change", (event) => {
    if (event.target.matches("[data-parent-student-select]")) {
      if (currentForm().dataset.dirty === "true"
        && !window.confirm("Bạn có thay đổi chưa lưu. Rời khỏi học sinh này và bỏ các thay đổi?")) {
        studentSelect.value = activeStudentId;
        return;
      }
      activeStudentId = studentSelect.value;
      renderSelectedStudent();
      return;
    }
    const quickSession = event.target.closest("[data-quick-session]");
    if (quickSession) {
      const quickAdd = quickSession.closest(".parent-quick-add");
      const isEvening = quickSession.value === "Tối";
      quickAdd.querySelector("[data-quick-times]").hidden = !isEvening;
      quickAdd.querySelector("[data-quick-period]").hidden = isEvening;
      return;
    }
    const dialog = event.target.closest("[data-lesson-dialog]");
    if (dialog && event.target.matches('[name="buoi"]')) syncLessonDialog(dialog, true);
  });

  content.addEventListener("keydown", (event) => {
    if (event.target.matches("[data-quick-subject]") && event.key === "Enter") {
      event.preventDefault();
      const form = currentForm();
      addQuickLessons(form, draftLessons, markChanged);
      return;
    }
  });

  content.addEventListener("click", (event) => {
    const form = currentForm();
    const action = event.target.closest("[data-lesson-action]");
    if (action) {
      const card = action.closest("[data-editor-lesson]");
      const lesson = draftLessons.find((item) => item.id === card?.dataset.editorLesson);
      if (!lesson) return;
      selectedLessonId = lesson.id;
      updateSelectedLesson(form, selectedLessonId);
      if (action.dataset.lessonAction === "update") {
        openLessonDialog(editor, lesson);
      } else if (action.dataset.lessonAction === "copy") {
        const copy = makeDraftLesson(lesson);
        draftLessons.push(copy);
        selectedLessonId = copy.id;
        markChanged();
        setStatus(status, `Đã sao chép ${copy.mon_hoc}. Kéo bản sao đến vị trí mới hoặc cập nhật chi tiết, rồi lưu.`);
      } else if (action.dataset.lessonAction === "delete") {
        if (!window.confirm(`Xóa tiết ${lesson.mon_hoc} khỏi thời khóa biểu? Bấm lưu để áp dụng thay đổi.`)) return;
        draftLessons = draftLessons.filter((item) => item.id !== lesson.id);
        selectedLessonId = "";
        markChanged();
        setStatus(status, `Đã xóa ${lesson.mon_hoc} khỏi bản chỉnh sửa. Bấm lưu để áp dụng.`);
      }
      return;
    }
    if (event.target.closest("[data-quick-add]")) {
      addQuickLessons(form, draftLessons, markChanged);
      return;
    }
    const card = event.target.closest("[data-editor-lesson]");
    if (card) {
      selectedLessonId = card.dataset.editorLesson;
      updateSelectedLesson(form, selectedLessonId);
    } else if (event.target.closest("[data-cancel-edit]")) {
      discardPendingPaletteLesson();
      editor.querySelector("[data-lesson-dialog]").close();
    }
  });

  content.addEventListener("dragstart", (event) => {
    const subjectItem = event.target.closest?.("[data-editor-subject]");
    if (subjectItem && content.contains(subjectItem)) {
      draggedSubject = subjectItem.dataset.editorSubject;
      currentForm().querySelector("[data-parent-editor-board]").classList.add("is-dragging");
      if (event.dataTransfer) {
        event.dataTransfer.setData("text/plain", draggedSubject);
        event.dataTransfer.effectAllowed = "copy";
      }
      return;
    }
    const card = event.target.closest?.("[data-editor-lesson]");
    if (!card || !content.contains(card)) return;
    draggedLessonId = card.dataset.editorLesson;
    selectedLessonId = draggedLessonId;
    card.closest("[data-parent-editor-board]").classList.add("is-dragging");
    updateSelectedLesson(currentForm(), selectedLessonId);
    if (event.dataTransfer) {
      event.dataTransfer.setData("text/plain", draggedLessonId);
      event.dataTransfer.effectAllowed = "move";
    }
  });
  content.addEventListener("dragover", (event) => {
    const target = event.target.closest?.("[data-editor-drop]");
    if ((!draggedLessonId && !draggedSubject) || !target || !content.contains(target)) return;
    event.preventDefault();
    target.closest("[data-parent-editor-board]").querySelectorAll(".drop-target-highlight")
      .forEach((cell) => cell.classList.remove("drop-target-highlight"));
    target.classList.add("drop-target-highlight");
    if (event.dataTransfer) event.dataTransfer.dropEffect = draggedSubject ? "copy" : "move";
  });
  content.addEventListener("dragleave", (event) => {
    const target = event.target.closest?.("[data-editor-drop]");
    if (target && !target.contains(event.relatedTarget)) target.classList.remove("drop-target-highlight");
  });
  content.addEventListener("drop", (event) => {
    const target = event.target.closest?.("[data-editor-drop]");
    if ((!draggedLessonId && !draggedSubject) || !target || !content.contains(target)) return;
    event.preventDefault();
    const { day, session, period } = target.dataset;
    if (draggedSubject) {
      const periodForLesson = session === "Tối" ? "1" : period;
      const duplicate = draftLessons.some((lesson) =>
        normalizeDay(lesson.thu) === day && lesson.buoi === session
        && normalizePeriod(lesson.tiet) === periodForLesson && lesson.mon_hoc === draggedSubject
      );
      if (duplicate) {
        setStatus(status, `${draggedSubject} đã có trong ô lịch này.`);
      } else {
        const lesson = makeDraftLesson({
          thu: day,
          buoi: session,
          tiet: periodForLesson,
          mon_hoc: draggedSubject,
        });
        draftLessons.push(lesson);
        selectedLessonId = lesson.id;
        if (session === "Tối") {
          pendingPaletteLessonId = lesson.id;
          renderEditorBoard(currentForm(), draftLessons, selectedLessonId, schoolLessons);
          setStatus(status, `Nhập giờ học cho ${draggedSubject} buổi tối.`);
          openLessonDialog(editor, lesson);
        } else {
          markChanged();
          setStatus(status, `Đã thêm ${draggedSubject} vào ${day}, buổi ${session}, tiết ${period}. Bấm lưu để áp dụng.`);
        }
      }
    } else {
      const lesson = draftLessons.find((item) => item.id === draggedLessonId);
      if (!lesson) return;
      const unchanged = normalizeDay(lesson.thu) === day && lesson.buoi === session
        && (session === "Tối" || normalizePeriod(lesson.tiet) === period);
      if (!unchanged) {
        lesson.thu = day;
        lesson.buoi = session;
        lesson.tiet = session === "Tối" ? "1" : period;
        if (session !== "Tối") {
          lesson.gio_bat_dau = "";
          lesson.gio_ket_thuc = "";
        }
        markChanged();
        if (session === "Tối" && (!lesson.gio_bat_dau || !lesson.gio_ket_thuc)) {
          setStatus(status, `Đã chuyển ${lesson.mon_hoc} sang buổi tối. Cập nhật giờ bắt đầu và kết thúc trước khi lưu.`);
        } else {
          setStatus(status, `Đã chuyển ${lesson.mon_hoc} đến ${day}, buổi ${session}${session === "Tối" ? "" : `, tiết ${period}`}. Bấm lưu để áp dụng.`);
        }
      } else {
        setStatus(status, `${lesson.mon_hoc} đã ở vị trí này.`);
      }
    }
    target.closest("[data-parent-editor-board]").classList.remove("is-dragging");
    target.closest("[data-parent-editor-board]").querySelectorAll(".drop-target-highlight")
      .forEach((cell) => cell.classList.remove("drop-target-highlight"));
    draggedLessonId = "";
    draggedSubject = "";
  });
  content.addEventListener("dragend", () => {
    draggedLessonId = "";
    draggedSubject = "";
    content.querySelectorAll("[data-parent-editor-board]").forEach((board) => {
      board.classList.remove("is-dragging");
      board.querySelectorAll(".drop-target-highlight").forEach((cell) => {
        cell.classList.remove("drop-target-highlight");
      });
    });
  });

  content.addEventListener("submit", async (event) => {
    const editForm = event.target.closest("[data-edit-lesson-form]");
    if (editForm) {
      event.preventDefault();
      const updated = draftLessons.find((lesson) => lesson.id === editForm.dataset.lessonId);
      if (!updated) return;
      const session = editForm.elements.buoi.value;
      const start = editForm.elements.gio_bat_dau.value;
      const end = editForm.elements.gio_ket_thuc.value;
      if (session === "Tối" && (!TIME_24H_PATTERN.test(start) || !TIME_24H_PATTERN.test(end) || start >= end)) {
        setStatus(status, "Nhập giờ tối theo định dạng HH:mm; giờ kết thúc phải sau giờ bắt đầu.", true);
        return;
      }
      Object.assign(updated, {
        thu: editForm.elements.thu.value,
        buoi: session,
        tiet: session === "Tối" ? "1" : editForm.elements.tiet.value,
        mon_hoc: editForm.elements.mon_hoc.value.trim(),
        giao_vien: editForm.elements.giao_vien.value.trim(),
        phong_hoc: editForm.elements.phong_hoc.value.trim(),
        gio_bat_dau: session === "Tối" ? start : "",
        gio_ket_thuc: session === "Tối" ? end : "",
      });
      if (pendingPaletteLessonId === updated.id) pendingPaletteLessonId = "";
      selectedLessonId = updated.id;
      markChanged();
      editor.querySelector("[data-lesson-dialog]").close();
      setStatus(status, `Đã cập nhật ${updated.mon_hoc} trong bản chỉnh sửa. Bấm lưu để áp dụng.`);
      return;
    }

    const form = event.target.closest("[data-parent-schedule-form]");
    if (!form) return;
    event.preventDefault();
    const student = selectedStudent();
    const button = form.querySelector("[data-save-schedule]");
    form.inert = true;
    form.setAttribute("aria-busy", "true");
    studentSelect.disabled = true;
    button.disabled = true;
    button.textContent = "Đang lưu...";
    setStatus(status, "Đang lưu thời khóa biểu...");
    try {
      const result = await requestJSON(`/api/parents/students/${student.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ho_va_ten: student.ho_va_ten,
          lop: student.lop,
          lessons: schedulePayload(draftLessons),
        }),
      });
      student.lessons = result.student.lessons;
      setFormDirty(form, status, false);
      renderEditorBoard(form, draftLessons, selectedLessonId, schoolLessons);
      setStatus(status, result.message);
    } catch (error) {
      setStatus(status, error.message, true);
    } finally {
      form.inert = false;
      form.removeAttribute("aria-busy");
      studentSelect.disabled = false;
      button.textContent = form.dataset.dirty === "true" ? "Lưu thay đổi" : "Lưu thời khóa biểu";
      button.disabled = false;
    }
  });
}

export { initializeEditor };
