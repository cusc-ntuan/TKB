import { clearCachedLessons, requestJSON as fetchJSON, resolveDefaultDay } from "./utils.js?v=__ASSET_VERSION__";
import { bindTimetableInteractions, renderTimetableView, sameDay, subjectTheme } from "./timetable-view.js?v=__ASSET_VERSION__";
import { buildAfternoonCalendar } from "./calendar-export.js?v=__ASSET_VERSION__";

const DATE_EFFECTIVE = "19/10/2026";

const DAY_ORDER = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật", "CN"];
const MODE_LABEL = {
  lop: "Lớp",
  giao_vien: "Giáo viên",
  ho_va_ten: "Học sinh",
};

const FILTER_STORAGE_KEY = "tkb-filters";
const LESSONS_CACHE_KEY = "tkb-lessons-cache";
const DATASET_STATUS_KEY = "tkb-dataset-status";
const PRESENCE_STORAGE_KEY = "tkb-client-id";
const PULL_REFRESH_THRESHOLD = 72;
const sharedParams = new URLSearchParams(window.location.search);
let lessonsRequestId = 0;

const savedFilters = (() => {
  try {
    return JSON.parse(localStorage.getItem(FILTER_STORAGE_KEY) || "{}");
  } catch (_err) {
    return {};
  }
})();

const state = {
  mode: MODE_LABEL[sharedParams.get("mode")] ? sharedParams.get("mode")
    : MODE_LABEL[savedFilters.mode] ? savedFilters.mode : "lop",
  view: sharedParams.get("view") === "day" || sharedParams.get("view") === "week"
    ? sharedParams.get("view") : savedFilters.view === "day" ? "day" : "week",
  day: sharedParams.get("day") || savedFilters.day || "",
  filters: null,
  lessons: [],
  parentLessons: [],
  parentStudents: [],
  learnedLessonsByStudent: new Map(),
  learnedLessonsReady: false,
  datasetVersion: "",
  effectiveDate: "",
};

const $ = (id) => document.getElementById(id);
const learnedLessonsCache = new Map();

function dayRank(value) {
  const i = DAY_ORDER.findIndex((d) => d.toLowerCase() === String(value).toLowerCase());
  return i === -1 ? 99 : i;
}

function defaultDay() {
  return resolveDefaultDay(new Date(), state.filters?.thu || []);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function fillSelect(el, values, placeholder) {
  const current = el.value;
  el.innerHTML = "";
  if (placeholder) {
    const first = document.createElement("option");
    first.value = "";
    first.textContent = placeholder;
    el.append(first);
  }
  for (const value of values) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = value;
    el.append(opt);
  }
  el.value = values.includes(current) ? current : "";
}

function saveFilters() {
  const entityByMode = savedFilters.entityByMode || {};
  const entityEl = $("entity");

  if (entityEl) entityByMode[state.mode] = entityEl.value;
  savedFilters.mode = state.mode;
  savedFilters.view = state.view;
  savedFilters.entityByMode = entityByMode;
  delete savedFilters.buoi;
  delete savedFilters.q;
  savedFilters.day = state.day;

  try {
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(savedFilters));
  } catch (_err) {}
  syncFiltersToUrl();
}

function syncFiltersToUrl() {
  const url = new URL(window.location.href);
  const modeKeys = Object.keys(MODE_LABEL);
  for (const key of [...modeKeys, "mode", "buoi", "q", "view", "day"]) {
    url.searchParams.delete(key);
  }
  url.searchParams.set("mode", state.mode);
  const entity = $("entity")?.value.trim() || savedFilters.entityByMode?.[state.mode] || "";
  if (entity) url.searchParams.set(state.mode, entity);
  url.searchParams.set("view", state.view);
  if (state.view === "day" && state.day) url.searchParams.set("day", state.day);
  window.history.replaceState(null, "", url);
}

function ensureSelectedModeAvailable() {
  if (state.filters?.ho_va_ten?.length || state.mode !== "ho_va_ten") return;
  state.mode = "lop";
  savedFilters.mode = state.mode;
  savedFilters.entityByMode = savedFilters.entityByMode || {};
  const classes = state.filters?.lop || [];
  savedFilters.entityByMode.lop = classes[0] || "";
  try {
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(savedFilters));
  } catch (_err) {}
}

function syncModeButtons() {
  const modeSelect = $("mode-select");
  if (modeSelect) {
    modeSelect.value = state.mode;
    return;
  }

  const modeRoot = $("modes");
  if (!modeRoot) return;
  for (const button of modeRoot.querySelectorAll("button")) {
    button.classList.toggle("active", button.dataset.mode === state.mode);
  }
}

function syncViewControls() {
  document.querySelectorAll("[data-view]").forEach((button) => {
    const active = button.dataset.view === state.view;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  document.querySelectorAll("[data-day]").forEach((button) => {
    const active = state.view === "day" && button.dataset.day === state.day;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

let flashTimeout;

function showFlash(message, isError = false) {
  const el = $("flash");
  if (!el) return;
  clearTimeout(flashTimeout);
  el.style.display = !message ? "none" : "";
  el.textContent = message;
  el.classList.toggle("error", isError);
  if (message) {
    flashTimeout = setTimeout(() => {
      el.style.display = "none";
      el.textContent = "";
    }, 5000);
  }
}

function dayNameForDate(date) {
  const names = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
  const preferred = names[date.getDay()];
  if (state.filters?.thu?.includes(preferred)) return preferred;
  if (preferred === "Chủ nhật" && state.filters?.thu?.includes("CN")) return "CN";
  return preferred;
}

function clientId() {
  let id = sessionStorage.getItem(PRESENCE_STORAGE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(PRESENCE_STORAGE_KEY, id);
  }
  return id;
}

async function updatePresence() {
  try {
    const result = await fetchJSON("/api/presence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: clientId() }),
    });
    const onlineEl = $("online-count");
    if (onlineEl) onlineEl.textContent = result.online;
  } catch (_err) {}
}

async function updateAnalytics() {
  try {
    const result = await fetchJSON("/api/analytics");
    const todayEl = $("today-viewers");
    const totalEl = $("total-viewers");
    if (!todayEl || !totalEl) return;

    const todayValue = result.todayVisitors ?? null;
    const totalValue = result.totalVisitors ?? null;

    todayEl.textContent = todayValue === null || todayValue === undefined ? "—" : todayValue;
    totalEl.textContent = totalValue === null || totalValue === undefined ? "—" : totalValue;

    const title = totalValue === null ? "Bật Web Analytics trên Vercel để hiển thị số người từng xem." : "Lượt truy cập hôm nay và tổng số truy cập từ Vercel Analytics.";
    todayEl.title = title;
    totalEl.title = title;
  } catch (_err) {
    const todayEl = $("today-viewers");
    const totalEl = $("total-viewers");
    if (todayEl) todayEl.textContent = "—";
    if (totalEl) totalEl.textContent = "—";
  }
}

function localDateInputValue(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function dateForWeekDay(anchorValue, lessonDay) {
  const weekdays = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "CN"];
  const normalizedDay = lessonDay === "Chủ nhật" ? "CN" : lessonDay;
  const targetIndex = weekdays.indexOf(normalizedDay);
  if (targetIndex < 0) return "";

  const date = new Date(`${anchorValue}T12:00:00`);
  const mondayOffset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - mondayOffset + targetIndex);
  return localDateInputValue(date);
}

function updateEffectiveDate(value) {
  const date = value ? value.split("-").reverse().join("/") : "";
  const effectiveDateValueEl = $("effective-date-value");
  if (effectiveDateValueEl) {
    effectiveDateValueEl.textContent = date || DATE_EFFECTIVE;
  }

  const metaDescriptionEl = document.querySelector('meta[name="description"]');
  if (metaDescriptionEl) {
    const description = "Tra cứu thời khóa biểu (TKB) Trường THPT Chuyên Lý Tự Trọng, Cần Thơ.";
    metaDescriptionEl.setAttribute("content", date ? `${description} Áp dụng từ ${date}.` : description);
  }
}

function datasetVersion(status) {
  return `${status?.updatedAt || ""}|${status?.effectiveDate || ""}`;
}

function readDatasetStatus() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DATASET_STATUS_KEY) || "null");
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch (_err) {
    return null;
  }
}

function writeDatasetStatus(status) {
  try {
    localStorage.setItem(DATASET_STATUS_KEY, JSON.stringify({
      updatedAt: status.updatedAt || null,
      effectiveDate: status.effectiveDate || null,
    }));
  } catch (_err) {}
}

function applyDatasetStatus(status, { persist = true } = {}) {
  const previous = state.datasetVersion;
  const version = datasetVersion(status);
  state.datasetVersion = version;
  state.effectiveDate = status?.effectiveDate || "";
  if (persist) writeDatasetStatus(status);
  updateEffectiveDate(status?.effectiveDate);
  if (previous && version && previous !== version) {
    clearCachedLessons();
    return { version, changed: true };
  }
  return { version, changed: false };
}

async function loadDataStatus() {
  const status = await fetchJSON("/api/data-status");
  return applyDatasetStatus(status);
}

async function loadFilters() {
  const urlParams = new URLSearchParams(window.location.search);
  const [publicFilters, parentTimetable] = await Promise.all([
    fetchJSON("/api/filters"),
    fetchJSON("/api/parents/timetable"),
  ]);
  state.parentLessons = parentTimetable.authenticated ? parentTimetable.lessons : [];
  state.parentStudents = parentTimetable.authenticated ? parentTimetable.students || [] : [];
  if (parentTimetable.authenticated) {
    const hasSharedSelection = ["mode", "lop", "giao_vien", "ho_va_ten"]
      .some((key) => urlParams.has(key));
    const hasSavedSelection = Object.values(savedFilters.entityByMode || {}).some(Boolean);
    if (!hasSharedSelection && !hasSavedSelection && parentTimetable.filters.ho_va_ten?.length) {
      state.mode = "ho_va_ten";
      savedFilters.entityByMode = savedFilters.entityByMode || {};
      savedFilters.entityByMode.ho_va_ten = parentTimetable.filters.ho_va_ten[0];
    }
  }
  state.filters = Object.fromEntries(Object.keys(publicFilters).map((key) => {
    const values = [...new Set([
      ...(publicFilters[key] || []),
      ...(parentTimetable.filters?.[key] || []),
    ])];
    values.sort((a, b) => key === "thu"
      ? dayRank(a) - dayRank(b) || String(a).localeCompare(String(b), "vi")
      : String(a).localeCompare(String(b), "vi"));
    return [key, values];
  }));
  ensureSelectedModeAvailable();
  const studentModeOption = $("mode-select")?.querySelector('option[value="ho_va_ten"]');
  const hasStudents = (state.filters.ho_va_ten || []).length > 0;
  if (studentModeOption) {
    studentModeOption.hidden = !hasStudents;
    studentModeOption.disabled = !hasStudents;
  }
  const buoiEl = $("buoi");
  if (buoiEl) {
    fillSelect(buoiEl, state.filters.buoi, "Cả ngày");
  }
  state.day = state.filters.thu.includes(urlParams.get("day"))
    ? urlParams.get("day") : state.filters.thu.includes(savedFilters.day)
      ? savedFilters.day : defaultDay();

  updateEntitySelect();
  const entityEl = $("entity");
  if (!entityEl) {
    syncModeButtons();
    syncViewControls();
    return;
  }

  const sharedEntity = urlParams.get(state.mode);
  const savedEntity = sharedEntity ?? savedFilters.entityByMode?.[state.mode] ?? "";
  if (sharedEntity !== null) {
    savedFilters.entityByMode = savedFilters.entityByMode || {};
    savedFilters.entityByMode[state.mode] = sharedEntity;
  }
  const entityValues = state.filters[state.mode] || [];
  if (entityEl.tagName === "INPUT" || entityValues.includes(savedEntity)) {
    entityEl.value = savedEntity;
  }
  const qEl = $("q");
  if (qEl) qEl.value = "";
  syncModeButtons();
  syncViewControls();
}

window.addEventListener("storage", (event) => {
  if (event.key !== FILTER_STORAGE_KEY || !event.newValue) return;
  try {
    const updatedFilters = JSON.parse(event.newValue);
    state.mode = MODE_LABEL[updatedFilters.mode] ? updatedFilters.mode : state.mode;
    Object.assign(savedFilters, updatedFilters);
    ensureSelectedModeAvailable();
  } catch (_err) {}
});

function selectedEntity() {
  const entityEl = $("entity");
  if (state.filters) return (entityEl?.value.trim() || "").trim();
  return (entityEl?.value.trim()
    || sharedParams.get(state.mode)
    || savedFilters.entityByMode?.[state.mode]
    || "").trim();
}

function lessonsQueryParams(entity = selectedEntity()) {
  const params = new URLSearchParams();
  const buoi = $("buoi")?.value || "";
  const q = $("q")?.value.trim() || "";
  if (entity) params.set(state.mode, entity);
  if (buoi) params.set("buoi", buoi);
  if (q) params.set("q", q);
  if (state.view === "day" && state.day) params.set("thu", state.day);
  return params;
}

function readCachedLessons(params) {
  try {
    const parsed = JSON.parse(localStorage.getItem(LESSONS_CACHE_KEY) || "null");
    if (!parsed || parsed.key !== params.toString() || !Array.isArray(parsed.lessons)) return null;
    if (!state.datasetVersion || parsed.version !== state.datasetVersion) return null;
    return parsed.lessons;
  } catch (_err) {
    return null;
  }
}

function writeCachedLessons(params, lessons) {
  if (!state.datasetVersion) return;
  try {
    localStorage.setItem(LESSONS_CACHE_KEY, JSON.stringify({
      key: params.toString(),
      version: state.datasetVersion,
      lessons,
    }));
  } catch (_err) {}
}

function paintCachedLessons() {
  const entity = selectedEntity();
  if (!entity) return false;
  const cached = readCachedLessons(lessonsQueryParams(entity));
  if (!cached) return false;
  state.lessons = cached;
  updatePrintHeading(entity);
  renderBoard();
  return true;
}

function updateEntitySelect() {
  const control = $("entity-control");
  if (!control) return;
  control.setAttribute("aria-label", MODE_LABEL[state.mode]);

  const values = state.filters?.[state.mode] || [];
  const current = sharedParams.get(state.mode) || savedFilters.entityByMode?.[state.mode] || $("entity")?.value || "";
  const defaultValue = values.includes(current) ? current : (current && !values.length ? current : "");

  if (!savedFilters.entityByMode) savedFilters.entityByMode = {};
  if (defaultValue && !savedFilters.entityByMode[state.mode]) {
    savedFilters.entityByMode[state.mode] = defaultValue;
  }

  if (state.mode === "ho_va_ten") {
    control.innerHTML = `<input id="entity" type="search" list="student-names" placeholder="Tìm học sinh..." autocomplete="on" />
      <datalist id="student-names"></datalist>`;
    const datalist = $("student-names");
    for (const name of values) {
      const opt = document.createElement("option");
      opt.value = name;
      datalist.append(opt);
    }
    const entityEl = $("entity");
    if (entityEl) entityEl.value = defaultValue;
    return;
  }

  control.innerHTML = `<select id="entity"></select>`;
  const entityEl = $("entity");
  const selectValues = values.length ? values : (defaultValue ? [defaultValue] : []);
  fillSelect(entityEl, selectValues, `Chọn ${MODE_LABEL[state.mode].toLowerCase()}`);
  entityEl.value = defaultValue;
}

function updatePrintHeading(entity = $("entity")?.value.trim() || "") {
  const heading = $("print-heading");
  if (!heading) return;
  const parts = [MODE_LABEL[state.mode], entity];
  if (state.view === "day") parts.push(state.day);
  else parts.push("Cả tuần");
  heading.textContent = `Thời khóa biểu${entity ? ` ${parts.join(" · ")}` : ""}`;
}

function filterParentLessons(params) {
  const entity = params.get(state.mode);
  const session = params.get("buoi");
  const day = params.get("thu");
  const query = params.get("q")?.toLocaleLowerCase("vi");
  return state.parentLessons.filter((lesson) => {
    if (entity && lesson[state.mode] !== entity) return false;
    if (session && lesson.buoi !== session) return false;
    if (day && !sameDay(lesson.thu, day)) return false;
    if (query) {
      const searchable = [
        lesson.ho_va_ten, lesson.lop, lesson.mon_hoc,
        lesson.phong_hoc, lesson.giao_vien, lesson.ghi_chu,
      ].join(" ").toLocaleLowerCase("vi");
      if (!searchable.includes(query)) return false;
    }
    return true;
  });
}

function learnedLessonKey(lesson) {
  const period = String(lesson.period ?? "").replace(/^tiết\s*/i, "").trim();
  return JSON.stringify([
    lesson.date,
    lesson.session,
    period,
  ]);
}

function rememberLearnedLesson(studentId, lesson) {
  const key = String(studentId);
  const records = state.learnedLessonsByStudent.get(key) || learnedLessonsCache.get(key) || [];
  if (!records.some((record) => learnedLessonKey(record) === learnedLessonKey(lesson))) {
    records.push(lesson);
  }
  state.learnedLessonsByStudent.set(key, records);
  learnedLessonsCache.set(key, records);
}

async function loadLearnedLessonsForStudent(studentId) {
  const key = String(studentId);
  if (!learnedLessonsCache.has(key)) {
    const result = await fetchJSON(`/api/parents/students/${key}/learned-lessons`);
    learnedLessonsCache.set(key, result.learnedLessons);
  }
  return learnedLessonsCache.get(key);
}

async function loadLessons() {
  const requestId = ++lessonsRequestId;
  state.learnedLessonsReady = false;
  state.learnedLessonsByStudent = new Map();
  saveFilters();
  const entity = selectedEntity();
  const params = lessonsQueryParams(entity);
  updatePrintHeading(entity);

  if (!entity) {
    state.lessons = [];
    renderFilterPrompt();
    return;
  }

  const cached = readCachedLessons(params);
  if (cached && requestId === lessonsRequestId) {
    state.lessons = cached;
    renderBoard();
  }

  let lessons;
  try {
    lessons = await fetchJSON(`/api/lessons?${params}`);
  } catch (error) {
    if (requestId !== lessonsRequestId) return;
    if (!cached) {
      state.lessons = [];
      renderBoard("Không thể tải thời khóa biểu. Vui lòng thử lại.");
    }
    showFlash(error.message, true);
    return;
  }
  if (requestId !== lessonsRequestId) return;
  writeCachedLessons(params, lessons);
  const selectedStudents = state.mode === "ho_va_ten"
    ? state.parentStudents.filter((student) => student.ho_va_ten === entity)
    : [];
  if (selectedStudents.length) {
    try {
      const reports = await Promise.all(selectedStudents.map(async (student) => [
        String(student.id),
        await loadLearnedLessonsForStudent(student.id),
      ]));
      if (requestId !== lessonsRequestId) return;
      state.learnedLessonsByStudent = new Map(reports);
      state.learnedLessonsReady = true;
    } catch (error) {
      if (requestId !== lessonsRequestId) return;
      showFlash(`Không thể tải trạng thái tiết đã học: ${error.message}`, true);
    }
  } else {
    state.learnedLessonsReady = true;
  }
  state.lessons = [...lessons, ...filterParentLessons(params)];
  renderBoard();
}

function renderFilterPrompt() {
  const board = $("board");
  const legend = $("legend");
  if (legend) legend.innerHTML = "";
  if (!board) return;
  board.innerHTML = `<p class="empty">Vui lòng chọn ${MODE_LABEL[state.mode].toLowerCase()} ở bộ lọc phía trên để xem thời khóa biểu.</p>`;
}

function uniqueSorted(values, rankFn) {
  return [...new Set(values)].sort((a, b) => {
    const ra = rankFn(a);
    const rb = rankFn(b);
    return ra === rb ? String(a).localeCompare(String(b), "vi") : ra - rb;
  });
}

function renderBoard(emptyMessage = "Không có tiết phù hợp bộ lọc. Hãy nhập Excel hoặc đổi bộ lọc.") {
  const board = $("board");
  if (!board) return;

  const lessons = state.view === "day"
    ? state.lessons.filter((lesson) => sameDay(lesson.thu, state.day))
    : state.lessons;
  const subjects = uniqueSorted(lessons.map((lesson) => lesson.mon_hoc), (value) => value.localeCompare(value, "vi"));
  const legend = $("legend");
  if (legend) {
    legend.innerHTML = subjects
      .map((subject) => {
        const theme = subjectTheme(subject);
        return `<span class="chip" style="--subject-color:${theme.color};--subject-soft:${theme.soft};border-color:${theme.color};color:${theme.color}">${escapeHtml(subject)}</span>`;
      })
      .join("");
  }

  board.innerHTML = renderTimetableView(lessons, {
    view: state.view,
    day: state.day,
    mode: state.mode,
    emptyMessage,
  });
  addLearnedLessonActions(board);
  bindLearnedLessonActions(board);
  bindTimetableInteractions(board, () => {
    showFlash("Kéo-thả chỉ làm nổi bật ô đích; thời khóa biểu chưa thay đổi.");
  });
}

function addLearnedLessonActions(board) {
  const selectedName = selectedEntity();
  if (!state.learnedLessonsReady || !state.parentStudents.length
    || state.mode !== "ho_va_ten" || !selectedName) return;

  const currentWeek = localDateInputValue();
  for (const card of board.querySelectorAll("[data-timetable-card]")) {
    const student = state.parentStudents.find((item) =>
      item.ho_va_ten === selectedName && item.lop === card.dataset.lessonClass
    );
    if (!student) continue;
    const lessonDate = state.view === "day"
      ? sameDay(card.dataset.lessonDay, state.day)
        ? dateForWeekDay(currentWeek, state.day) : ""
      : dateForWeekDay(currentWeek, card.dataset.lessonDay);
    if (!lessonDate
      || card.dataset.lessonClass !== student.lop
      || !card.dataset.lessonSession
      || !card.dataset.lessonPeriod
      || !card.dataset.lessonSubject) continue;
    const learnedRecord = {
      date: lessonDate,
      session: card.dataset.lessonSession,
      period: card.dataset.lessonPeriod,
      subject: card.dataset.lessonSubject,
      teacher: card.dataset.lessonTeacher || "",
    };
    const alreadyLearned = (state.learnedLessonsByStudent.get(String(student.id)) || [])
      .some((record) => learnedLessonKey(record) === learnedLessonKey(learnedRecord));
    const button = document.createElement("button");
    button.className = "lesson-confirm-action";
    button.type = "button";
    button.draggable = false;
    button.dataset.confirmLearned = "true";
    button.dataset.studentId = String(student.id);
    button.dataset.learnedDate = lessonDate;
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.7"></circle><path d="m6.5 10 2.2 2.2 4.8-4.8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"></path></svg>';
    const lessonDateLabel = new Date(`${lessonDate}T00:00:00`).toLocaleDateString("vi-VN");
    button.setAttribute(
      "aria-label",
      alreadyLearned
        ? `Đã xác nhận học ${card.dataset.lessonSubject} ngày ${lessonDateLabel}`
        : `Xác nhận đã học ${card.dataset.lessonSubject} ngày ${lessonDateLabel}`
    );
    button.title = alreadyLearned ? "Đã xác nhận" : "Xác nhận đã học";
    if (alreadyLearned) {
      button.disabled = true;
      button.classList.add("is-saved");
    }
    card.classList.add("has-lesson-confirm-action");
    card.append(button);
  }
}

function bindLearnedLessonActions(board) {
  if (board.dataset.learnedLessonBound) return;
  board.dataset.learnedLessonBound = "true";
  board.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-confirm-learned]");
    if (!button || !board.contains(button)) return;
    const card = button.closest("[data-timetable-card]");
    const subject = card?.dataset.lessonSubject || "";
    const teacher = card?.dataset.lessonTeacher || "";
    const date = button.dataset.learnedDate || "";
    if (!date || !subject) {
      showFlash("Vui lòng chọn ngày học và môn học.", true);
      return;
    }
    const dateLabel = new Date(`${date}T00:00:00`).toLocaleDateString("vi-VN");
    if (!window.confirm(`Xác nhận đã học ${subject} ngày ${dateLabel}?`)) return;

    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    try {
      await fetchJSON(
        `/api/parents/students/${button.dataset.studentId}/learned-lessons`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date,
            session: card.dataset.lessonSession,
            period: card.dataset.lessonPeriod,
            subject,
            teacher,
          }),
        }
      );
      const learnedRecord = {
        date,
        session: card.dataset.lessonSession,
        period: card.dataset.lessonPeriod,
        subject,
        teacher,
      };
      const studentId = button.dataset.studentId;
      rememberLearnedLesson(studentId, learnedRecord);
      button.classList.add("is-saved");
      button.setAttribute("aria-label", `Đã xác nhận học ${subject} ngày ${dateLabel}`);
      button.title = "Đã xác nhận";
      button.removeAttribute("aria-busy");
    } catch (error) {
      if (error.message === "Tiết học này đã được xác nhận trước đó.") {
        rememberLearnedLesson(button.dataset.studentId, {
          date,
          session: card.dataset.lessonSession,
          period: card.dataset.lessonPeriod,
          subject,
          teacher,
        });
        button.classList.add("is-saved");
        button.setAttribute("aria-label", `Đã xác nhận học ${subject} ngày ${dateLabel}`);
        button.title = "Đã xác nhận";
      } else {
        button.disabled = false;
      }
      button.removeAttribute("aria-busy");
      showFlash(error.message, true);
    }
  });
}

const modeSelect = $("mode-select");
if (modeSelect) {
  modeSelect.addEventListener("change", (e) => {
    saveFilters();
    state.mode = e.target.value;
    syncModeButtons();
    updateEntitySelect();
    loadLessons();
  });
}

const modesEl = $("modes");
if (modesEl) {
  modesEl.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    saveFilters();
    state.mode = btn.dataset.mode;
    syncModeButtons();
    updateEntitySelect();
    loadLessons();
  });
}

const viewControlsEl = $("view-controls");
if (viewControlsEl) {
  viewControlsEl.addEventListener("click", (e) => {
    const button = e.target.closest("[data-view]");
    if (!button) return;
    state.view = button.dataset.view;
    saveFilters();
    syncViewControls();
    updatePrintHeading();
    loadLessons();
  });
}

const entityControl = $("entity-control");
if (entityControl) {
  entityControl.addEventListener("change", loadLessons);
  entityControl.addEventListener("input", (e) => {
    if (e.target.id !== "entity") return;
    clearTimeout(e.target._t);
    e.target._t = setTimeout(loadLessons, 220);
  });
}

const buoiEl = $("buoi");
if (buoiEl) buoiEl.addEventListener("change", loadLessons);

const dayButtons = $("day-buttons");
if (dayButtons) {
  dayButtons.addEventListener("click", (e) => {
    const button = e.target.closest("[data-day]");
    if (!button) return;
    state.view = "day";
    state.day = button.dataset.day;
    saveFilters();
    syncViewControls();
    updatePrintHeading();
    loadLessons();
  });
}

const todayBtn = $("today");
if (todayBtn) {
  todayBtn.addEventListener("click", () => {
    const today = new Date();
    state.view = "day";
    state.day = dayNameForDate(today);
    saveFilters();
    syncViewControls();
    updatePrintHeading();
    loadLessons();
  });
}

const searchEl = $("q");
if (searchEl) {
  searchEl.addEventListener("input", () => {
    clearTimeout(searchEl._t);
    searchEl._t = setTimeout(loadLessons, 220);
  });
}

const printBtn = $("print");
if (printBtn) printBtn.addEventListener("click", () => window.print());

function visibleLessons() {
  return state.view === "day"
    ? state.lessons.filter((lesson) => lesson.thu === state.day)
    : state.lessons;
}

function downloadCalendarFile(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const shareLinkBtn = $("share-link");
if (shareLinkBtn) {
  shareLinkBtn.addEventListener("click", async () => {
    saveFilters();
    const entity = selectedEntity();
    if (!entity) {
      showFlash(`Vui lòng chọn ${MODE_LABEL[state.mode].toLowerCase()} trước khi thêm lịch.`, true);
      return;
    }

    shareLinkBtn.disabled = true;
    try {
      const params = new URLSearchParams({ [state.mode]: entity, buoi: "Chiều" });
      const lessons = await fetchJSON(`/api/lessons?${params}`);
      const calendar = buildAfternoonCalendar([
        ...lessons,
        ...filterParentLessons(params),
      ], {
        effectiveDate: state.effectiveDate,
        entityLabel: entity,
      });
      if (!calendar) {
        showFlash("Không còn tiết học buổi chiều trong tuần này để thêm vào lịch.", true);
        return;
      }

      const safeEntity = entity.replace(/[^\p{L}\p{N}-]+/gu, "-").replace(/^-|-$/g, "");
      const file = new File(
        [calendar],
        `thoi-khoa-bieu-buoi-chieu-${safeEntity || "lich"}.ics`,
        { type: "text/calendar;charset=utf-8" }
      );
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({
          title: "Lịch học buổi chiều",
          text: "Lịch học buổi chiều trong tuần này, nhắc trước 30 phút.",
          files: [file],
        });
        showFlash("Đã chia sẻ tệp lịch. Chọn Lịch để thêm sự kiện.");
      } else {
        downloadCalendarFile(file);
        showFlash("Đã tải tệp lịch. Mở tệp bằng ứng dụng Lịch để thêm sự kiện.");
      }
    } catch (error) {
      if (error.name === "AbortError") return;
      showFlash(error.message, true);
    } finally {
      shareLinkBtn.disabled = false;
    }
  });
}

const reloadBtn = $("reload");
if (reloadBtn) reloadBtn.addEventListener("click", () => window.location.reload());

const feedbackDialog = $("feedback-dialog");
const feedbackForm = $("feedback-form");
const feedbackStatus = $("feedback-status");
const feedbackSubmit = $("submit-feedback");
const openFeedbackBtn = $("open-feedback");
if (feedbackDialog && feedbackForm && feedbackStatus && feedbackSubmit && openFeedbackBtn) {
  openFeedbackBtn.addEventListener("click", () => feedbackDialog.showModal());
  $("close-feedback")?.addEventListener("click", () => feedbackDialog.close());
  $("cancel-feedback")?.addEventListener("click", () => feedbackDialog.close());
  feedbackForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    feedbackStatus.textContent = "Đang gửi góp ý…";
    feedbackStatus.classList.remove("error");
    feedbackSubmit.disabled = true;

    const formData = new FormData(feedbackForm);
    try {
      const result = await fetchJSON("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(formData)),
      });
      feedbackForm.reset();
      feedbackStatus.textContent = `${result.message}`;
    } catch (error) {
      feedbackStatus.textContent = error.message;
      feedbackStatus.classList.add("error");
    } finally {
      feedbackSubmit.disabled = false;
    }
  });
}

const pullRefreshEl = $("pull-refresh");
let pullStartY = 0;
let pullDistance = 0;
let isPulling = false;

function resetPullRefresh() {
  pullStartY = 0;
  pullDistance = 0;
  isPulling = false;
  if (!pullRefreshEl) return;
  pullRefreshEl.classList.remove("visible", "ready");
  pullRefreshEl.style.setProperty("--pull-distance", "0px");
}

if (pullRefreshEl) {
  document.addEventListener("touchstart", (event) => {
    if (window.scrollY > 0 || event.touches.length !== 1) return;
    pullStartY = event.touches[0].clientY;
    isPulling = true;
  }, { passive: true });

  document.addEventListener("touchmove", (event) => {
    if (!isPulling || event.touches.length !== 1) return;
    pullDistance = Math.max(0, event.touches[0].clientY - pullStartY);
    if (!pullDistance) return;
    event.preventDefault();
    const visibleDistance = Math.min(pullDistance, PULL_REFRESH_THRESHOLD + 24);
    pullRefreshEl.classList.add("visible");
    pullRefreshEl.classList.toggle("ready", pullDistance >= PULL_REFRESH_THRESHOLD);
    pullRefreshEl.style.setProperty("--pull-distance", `${visibleDistance}px`);
    pullRefreshEl.textContent = pullDistance >= PULL_REFRESH_THRESHOLD
      ? "Thả để tải lại"
      : "Kéo xuống để tải lại";
  }, { passive: false });

  document.addEventListener("touchend", () => {
    if (!isPulling) return;
    const shouldReload = pullDistance >= PULL_REFRESH_THRESHOLD;
    resetPullRefresh();
    if (shouldReload) window.location.reload();
  }, { passive: true });

  document.addEventListener("touchcancel", resetPullRefresh, { passive: true });
}

(async function init() {
  const remembered = readDatasetStatus();
  if (remembered) applyDatasetStatus(remembered, { persist: false });
  updateEntitySelect();
  const painted = paintCachedLessons();
  updatePresence();
  updateAnalytics();
  try {
    if (!painted) showFlash("Đang tải dữ liệu…");
    const [, statusResult] = await Promise.all([loadFilters(), loadDataStatus()]);
    if (statusResult?.changed) {
      state.lessons = [];
      const board = $("board");
      if (board) board.innerHTML = `<p class="empty">Đang tải thời khóa biểu mới…</p>`;
      showFlash("Đang tải thời khóa biểu mới…");
    }
    await loadLessons();
    showFlash("");
  } catch (err) {
    showFlash(err.message, true);
  }
})();
