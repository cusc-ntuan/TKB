const DAY_ORDER = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật", "CN"];
const SESSION_ORDER = { Sáng: 0, Chiều: 1, Tối: 2 };
const SUNDAY_NAMES = new Set(["CN", "Chủ nhật"]);
const SESSION_TIMES = {
  Sáng: {
    note: "Tập trung 06:50 - 07:00 · Ra chơi 08:35 - 09:05",
    periods: {
      1: "07:00 - 07:45",
      2: "07:50 - 08:35",
      3: "09:05 - 09:50",
      4: "09:55 - 10:40",
      5: "10:45 - 11:30",
    },
  },
  Chiều: {
    note: "Tiết 1 bắt đầu lúc 12:50 · Giải lao 15:15 - 15:25",
    periods: {
      1: "12:50 - 13:35",
      2: "13:40 - 14:25",
      3: "14:30 - 15:15",
      4: "15:25 - 16:10",
      5: "16:15 - 17:00",
    },
  },
};

const FALLBACK_THEMES = [
  { color: "#475569", soft: "#F1F5F9" },
  { color: "#B45309", soft: "#FFFBEB" },
  { color: "#0F766E", soft: "#F0FDFA" },
  { color: "#BE185D", soft: "#FFF1F2" },
  { color: "#0369A1", soft: "#F0F9FF" },
];

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function normalizedSubject(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function subjectTheme(subject) {
  const name = normalizedSubject(subject);
  if (/\btoan\b|math/.test(name)) return { color: "#2563EB", soft: "#EFF6FF" };
  if (/ngu van|van hoc|literature|vietnamese/.test(name)) {
    return { color: "#E76F51", soft: "#FFF4EF" };
  }
  if (/tieng anh|english|\banh\b/.test(name)) {
    return { color: "#7C3AED", soft: "#F5F3FF" };
  }
  if (/vat ly|hoa hoc|sinh hoc|tu nhien|khoa hoc|physics|chemistry|biology/.test(name)) {
    return { color: "#0F766E", soft: "#ECFDF5" };
  }

  let hash = 0;
  for (const character of String(subject ?? "")) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return FALLBACK_THEMES[hash % FALLBACK_THEMES.length];
}

function dayRank(value) {
  const index = DAY_ORDER.findIndex((day) => day.toLowerCase() === String(value).toLowerCase());
  return index < 0 ? 99 : index;
}

function sameDay(left, right) {
  return left === right || (SUNDAY_NAMES.has(left) && SUNDAY_NAMES.has(right));
}

function periodRank(value) {
  const number = Number.parseInt(String(value).replace(/[^\d]/g, ""), 10);
  return Number.isNaN(number) ? 99 : number;
}

function periodLabel(value) {
  return String(value).replace(/^tiết\s*/i, "").trim();
}

function uniqueSorted(values, rank) {
  return [...new Set(values)].sort((a, b) => {
    const difference = rank(a) - rank(b);
    return difference || String(a).localeCompare(String(b), "vi");
  });
}

function periodTime(session, period) {
  return SESSION_TIMES[session]?.periods[periodRank(period)] || "";
}

function lessonCard(lesson, mode) {
  const subject = lesson.mon_hoc || "(Trống)";
  const theme = subjectTheme(subject);
  const detail = {
    lop: [lesson.giao_vien, lesson.phong_hoc].filter(Boolean).join(" · "),
    giao_vien: [lesson.lop, lesson.phong_hoc].filter(Boolean).join(" · "),
    ho_va_ten: [lesson.lop, lesson.giao_vien].filter(Boolean).join(" · "),
    parent: [lesson.giao_vien, lesson.phong_hoc].filter(Boolean).join(" · "),
  }[mode] || "";
  const time = lesson.gio_bat_dau && lesson.gio_ket_thuc
    ? `<p class="lesson-time">${escapeHtml(lesson.gio_bat_dau)} - ${escapeHtml(lesson.gio_ket_thuc)}</p>`
    : "";
  const description = detail ? `<p>${escapeHtml(detail)}</p>` : "";
  const note = lesson.ghi_chu ? `<p>${escapeHtml(lesson.ghi_chu)}</p>` : "";
  const type = lesson.loai_tiet ? `<span class="tag">${escapeHtml(lesson.loai_tiet)}</span>` : "";
  return `<article class="lesson" style="--subject-color:${theme.color};--subject-soft:${theme.soft}" draggable="${mode === "parent" ? "false" : "true"}" data-timetable-card
    data-lesson-day="${escapeHtml(lesson.thu)}"
    data-lesson-class="${escapeHtml(lesson.lop)}"
    data-lesson-session="${escapeHtml(lesson.buoi)}"
    data-lesson-period="${escapeHtml(lesson.tiet)}"
    data-lesson-subject="${escapeHtml(lesson.mon_hoc)}"
    data-lesson-teacher="${escapeHtml(lesson.giao_vien)}">
    <h3>${escapeHtml(subject)}</h3>
    ${time}
    ${description}
    ${note}
    ${type}
  </article>`;
}

function renderCards(items, mode, sortByTime = false) {
  const seen = new Set();
  const unique = (items || []).filter((item) => {
    const key = [
      item.mon_hoc, item.giao_vien, item.phong_hoc, item.lop,
      item.loai_tiet, item.gio_bat_dau, item.gio_ket_thuc,
    ].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (sortByTime) {
    unique.sort((a, b) => (a.gio_bat_dau || "").localeCompare(b.gio_bat_dau || ""));
  }
  return unique.length ? unique.map((lesson) => lessonCard(lesson, mode)).join("")
    : '<span class="empty-cell">-</span>';
}

function renderCell(day, session, period, items, mode, sortByTime = false) {
  return `<td data-drop-target data-day="${escapeHtml(day)}" data-session="${escapeHtml(session)}" data-period="${escapeHtml(period)}">${renderCards(items, mode, sortByTime)}</td>`;
}

function sessionClass(session) {
  return {
    Sáng: "morning",
    Chiều: "afternoon",
    Tối: "evening",
  }[session] || "other";
}

function sessionTitle(session) {
  if (session === "—") return "Chưa xác định";
  return `Buổi ${session}`;
}

function renderSessionHeader(session, note = "") {
  return `<div class="session-title"><span></span><div><h2>${escapeHtml(sessionTitle(session))}</h2>${note ? `<p>${escapeHtml(note)}</p>` : ""}</div></div>`;
}

function renderWeeklySession(lessons, days, session, mode) {
  const sessionLessons = lessons.filter((lesson) => (lesson.buoi || "—") === session);
  if (session === "Tối") {
    const cells = days.map((day) => renderCell(
      day,
      session,
      "",
      sessionLessons.filter((lesson) => lesson.thu === day),
      mode,
      true
    )).join("");
    return `<section class="session-board session-board--${sessionClass(session)}">
      ${renderSessionHeader(session)}
      <table class="grid week-grid"><thead><tr><th>Buổi</th>${days.map((day) => `<th>${escapeHtml(day)}</th>`).join("")}</tr></thead>
        <tbody><tr><td><strong>Buổi tối</strong></td>${cells}</tr></tbody>
      </table>
    </section>`;
  }

  const periods = uniqueSorted(sessionLessons.map((lesson) => lesson.tiet), periodRank);
  const rows = periods.map((period) => {
    const cells = days.map((day) => renderCell(
      day,
      session,
      period,
      sessionLessons.filter((lesson) => lesson.thu === day && lesson.tiet === period),
      mode
    )).join("");
    const time = periodTime(session, period);
    return `<tr><td><strong>Tiết ${escapeHtml(periodLabel(period))}</strong>${time ? `<small>${escapeHtml(time)}</small>` : ""}</td>${cells}</tr>`;
  }).join("");
  return `<section class="session-board session-board--${sessionClass(session)}">
    ${renderSessionHeader(session, SESSION_TIMES[session]?.note)}
    <table class="grid week-grid"><thead><tr><th>Tiết / giờ</th>${days.map((day) => `<th>${escapeHtml(day)}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </section>`;
}

function renderDaySession(lessons, day, session, mode) {
  const sessionLessons = lessons.filter((lesson) => lesson.buoi === session);
  const periods = uniqueSorted(sessionLessons.map((lesson) => lesson.tiet), periodRank);
  const rows = periods.map((period) => {
    const time = periodTime(session, period);
    const items = sessionLessons.filter((lesson) => lesson.tiet === period);
    return `<tr>
      <td><strong>Tiết ${escapeHtml(periodLabel(period))}</strong>${time ? `<small>${escapeHtml(time)}</small>` : ""}</td>
      ${renderCell(day, session, period, items, mode)}
    </tr>`;
  }).join("");
  return `<section class="session-board session-board--${sessionClass(session)}">
    ${renderSessionHeader(session, SESSION_TIMES[session]?.note)}
    <table class="grid timetable-day-grid"><thead><tr><th>Tiết / giờ</th><th>Môn học</th></tr></thead><tbody>${rows}</tbody></table>
  </section>`;
}

function renderDayEvening(lessons, day, mode) {
  const items = lessons.filter((lesson) => lesson.buoi === "Tối");
  return `<section class="session-board session-board--evening">
    ${renderSessionHeader("Tối")}
    <table class="grid timetable-day-grid"><thead><tr><th>Buổi</th><th>Môn học</th></tr></thead>
      <tbody><tr><td><strong>Buổi tối</strong></td>${renderCell(day, "Tối", "", items, mode, true)}</tr></tbody>
    </table>
  </section>`;
}

function renderLunchBreak() {
  return `<div class="midday-break" role="separator" aria-label="Nghỉ trưa từ 11:30 đến 12:50">
    <span></span><strong>Nghỉ trưa</strong><time>11:30 - 12:50</time><span></span>
  </div>`;
}

function renderDayView(lessons, day, mode) {
  const dayLessons = lessons.filter((lesson) => sameDay(lesson.thu, day));
  if (!dayLessons.length) return `<p class="empty">Không có tiết học trong ngày này.</p>`;
  const morning = dayLessons.filter((lesson) => lesson.buoi === "Sáng");
  const afternoon = dayLessons.filter((lesson) => lesson.buoi === "Chiều");
  const evening = dayLessons.filter((lesson) => lesson.buoi === "Tối");
  const sections = [];
  if (morning.length) sections.push(renderDaySession(dayLessons, day, "Sáng", mode));
  if (morning.length && afternoon.length) sections.push(renderLunchBreak());
  if (afternoon.length) sections.push(renderDaySession(dayLessons, day, "Chiều", mode));
  if (evening.length) sections.push(renderDayEvening(dayLessons, day, mode));

  const otherSessions = uniqueSorted(
    dayLessons.map((lesson) => lesson.buoi || "—").filter((session) => !["Sáng", "Chiều", "Tối"].includes(session)),
    (session) => SESSION_ORDER[session] ?? 99
  );
  for (const session of otherSessions) {
    sections.push(renderDaySession(dayLessons, day, session, mode));
  }
  return `<div class="timetable-stack timetable-day-stack">
    <div class="timetable-day-heading"><h2>${escapeHtml(day)}</h2><p>Thời khóa biểu theo ngày</p></div>
    ${sections.join("")}
  </div>`;
}

function renderWeekView(lessons, mode) {
  const days = uniqueSorted(lessons.map((lesson) => lesson.thu), dayRank);
  const sessions = uniqueSorted(
    lessons.map((lesson) => lesson.buoi || "—"),
    (session) => SESSION_ORDER[session] ?? 99
  );
  const sections = [];
  for (const session of sessions) {
    if (session === "Chiều" && sessions.includes("Sáng")) sections.push(renderLunchBreak());
    sections.push(renderWeeklySession(lessons, days, session, mode));
  }
  return `<div class="timetable-stack timetable-week-stack">${sections.join("")}</div>`;
}

function renderTimetableView(lessons, {
  view = "week",
  day = "",
  mode = "parent",
  emptyMessage = "Chưa có thời khóa biểu.",
} = {}) {
  if (!lessons.length) return `<p class="empty">${escapeHtml(emptyMessage)}</p>`;
  if (view === "day") {
    const selectedDay = day || uniqueSorted(lessons.map((lesson) => lesson.thu), dayRank)[0];
    return renderDayView(lessons, selectedDay, mode);
  }
  return renderWeekView(lessons, mode);
}

function bindTimetableInteractions(root, onDropPreview = () => {}) {
  if (!root || root.dataset.timetableInteractionsBound) return;
  root.dataset.timetableInteractionsBound = "true";
  let dragging = false;

  const clearTargets = () => {
    root.querySelectorAll(".drop-target-highlight").forEach((target) => {
      target.classList.remove("drop-target-highlight");
    });
  };

  root.addEventListener("dragstart", (event) => {
    const source = event.target.closest?.("[data-timetable-card]");
    if (!source || !root.contains(source)) return;
    dragging = true;
    root.classList.add("is-dragging");
    event.dataTransfer?.setData("text/plain", source.querySelector("h3")?.textContent || "");
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
  });

  root.addEventListener("dragover", (event) => {
    const target = event.target.closest?.("[data-drop-target]");
    if (!dragging || !target || !root.contains(target)) return;
    event.preventDefault();
    clearTargets();
    target.classList.add("drop-target-highlight");
  });

  root.addEventListener("dragleave", (event) => {
    const target = event.target.closest?.("[data-drop-target]");
    if (target && !target.contains(event.relatedTarget)) target.classList.remove("drop-target-highlight");
  });

  root.addEventListener("drop", (event) => {
    const target = event.target.closest?.("[data-drop-target]");
    if (!dragging || !target || !root.contains(target)) return;
    event.preventDefault();
    clearTargets();
    dragging = false;
    root.classList.remove("is-dragging");
    onDropPreview(target);
  });

  root.addEventListener("dragend", () => {
    dragging = false;
    clearTargets();
    root.classList.remove("is-dragging");
  });
}

export { bindTimetableInteractions, renderTimetableView, sameDay, subjectTheme };
