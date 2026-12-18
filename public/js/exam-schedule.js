import { subjectTheme } from "./timetable-view.js?v=__ASSET_VERSION__";

const GRADES = [10, 11, 12];
const TICK_MINUTES = 15;
const TICK_HEIGHT = 24;
const TIMELINES = [
  { label: "Buổi sáng", startTime: "07:15", endTime: "11:15" },
  { label: "Buổi chiều", startTime: "13:45", endTime: "15:30" },
];

export const EXAMS = [
  { weekday: "Thứ Hai", date: "2026-12-28", subject: "Ngữ văn 12", duration: 90, callTime: "07:15", startTime: "07:30", endTime: "09:00", grades: [12] },
  { weekday: "Thứ Hai", date: "2026-12-28", subject: "Toán 12", duration: 90, callTime: "13:45", startTime: "14:00", endTime: "15:30", grades: [12] },
  { weekday: "Thứ Hai", date: "2027-01-04", subject: "Môn chuyên 10, 11", duration: 90, callTime: "07:15", startTime: "07:30", endTime: "09:00", grades: [10, 11] },
  { weekday: "Thứ Hai", date: "2027-01-04", subject: "Công nghệ 10, 11", duration: 45, callTime: "09:30", startTime: "09:45", endTime: "10:30", grades: [10, 11] },
  { weekday: "Thứ Hai", date: "2027-01-04", subject: "Giáo dục KT&PL 12", duration: 45, callTime: "09:30", startTime: "09:45", endTime: "10:30", grades: [12] },
  { weekday: "Thứ Hai", date: "2027-01-04", subject: "Công nghệ 12 (Nông nghiệp)", duration: 45, callTime: "09:30", startTime: "09:45", endTime: "10:30", grades: [12] },
  { weekday: "Thứ Ba", date: "2027-01-05", subject: "Tin học 10", duration: 45, callTime: "07:15", startTime: "07:30", endTime: "08:15", grades: [10] },
  { weekday: "Thứ Ba", date: "2027-01-05", subject: "Ngữ văn 11", duration: 90, callTime: "07:15", startTime: "07:30", endTime: "09:00", grades: [11] },
  { weekday: "Thứ Ba", date: "2027-01-05", subject: "Ngữ văn 10", duration: 90, callTime: "09:30", startTime: "09:45", endTime: "11:15", grades: [10] },
  { weekday: "Thứ Ba", date: "2027-01-05", subject: "Tin học 11, 12", duration: 45, callTime: "09:30", startTime: "09:45", endTime: "10:30", grades: [11, 12] },
  { weekday: "Thứ Tư", date: "2027-01-06", subject: "Hóa học 10", duration: 45, callTime: "07:15", startTime: "07:30", endTime: "08:15", grades: [10] },
  { weekday: "Thứ Tư", date: "2027-01-06", subject: "Tiếng Anh 11, 12", duration: 60, callTime: "07:15", startTime: "07:30", endTime: "08:30", grades: [11, 12] },
  { weekday: "Thứ Tư", date: "2027-01-06", subject: "Tiếng Anh 10", duration: 60, callTime: "09:00", startTime: "09:15", endTime: "10:15", grades: [10] },
  { weekday: "Thứ Tư", date: "2027-01-06", subject: "Hóa học 11, 12", duration: 45, callTime: "09:00", startTime: "09:15", endTime: "10:00", grades: [11, 12] },
  { weekday: "Thứ Năm", date: "2027-01-07", subject: "Vật lí 10", duration: 45, callTime: "07:15", startTime: "07:30", endTime: "08:15", grades: [10] },
  { weekday: "Thứ Năm", date: "2027-01-07", subject: "Lịch sử 11, 12", duration: 45, callTime: "07:15", startTime: "07:30", endTime: "08:15", grades: [11, 12] },
  { weekday: "Thứ Năm", date: "2027-01-07", subject: "Lịch sử 10", duration: 45, callTime: "09:00", startTime: "09:15", endTime: "10:00", grades: [10] },
  { weekday: "Thứ Năm", date: "2027-01-07", subject: "Vật lí 11, 12", duration: 45, callTime: "09:00", startTime: "09:15", endTime: "10:00", grades: [11, 12] },
  { weekday: "Thứ Sáu", date: "2027-01-08", subject: "Địa lí 10", duration: 45, callTime: "07:15", startTime: "07:30", endTime: "08:15", grades: [10] },
  { weekday: "Thứ Sáu", date: "2027-01-08", subject: "Toán 11", duration: 90, callTime: "07:15", startTime: "07:30", endTime: "09:00", grades: [11] },
  { weekday: "Thứ Sáu", date: "2027-01-08", subject: "Toán 10", duration: 90, callTime: "09:30", startTime: "09:45", endTime: "11:15", grades: [10] },
  { weekday: "Thứ Sáu", date: "2027-01-08", subject: "Địa lí 11", duration: 45, callTime: "09:30", startTime: "09:45", endTime: "10:30", grades: [11] },
  { weekday: "Thứ Sáu", date: "2027-01-08", subject: "Sinh học 12", duration: 45, callTime: "09:30", startTime: "09:45", endTime: "10:30", grades: [12] },
  { weekday: "Thứ Bảy", date: "2027-01-09", subject: "Sinh học 10, 11", duration: 45, callTime: "07:15", startTime: "07:30", endTime: "08:15", grades: [10, 11] },
  { weekday: "Thứ Bảy", date: "2027-01-09", subject: "Địa lí 12", duration: 45, callTime: "07:15", startTime: "07:30", endTime: "08:15", grades: [12] },
  { weekday: "Thứ Bảy", date: "2027-01-09", subject: "Tiếng Pháp 12", duration: 60, callTime: "07:15", startTime: "07:30", endTime: "08:30", grades: [12] },
  { weekday: "Thứ Bảy", date: "2027-01-09", subject: "Công nghệ 12 (Công nghiệp)", duration: 45, callTime: "07:15", startTime: "07:30", endTime: "08:15", grades: [12] },
  { weekday: "Thứ Bảy", date: "2027-01-09", subject: "Giáo dục KT&PL 10, 11", duration: 45, callTime: "09:00", startTime: "09:15", endTime: "10:00", grades: [10, 11] },
];

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function timeToMinutes(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function minutesToTime(value) {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

export function generateTimeTicks(startTime, endTime) {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (end <= start || (end - start) % TICK_MINUTES !== 0) {
    throw new Error("Khoảng thời gian không chia hết theo mốc 15 phút.");
  }
  return Array.from(
    { length: (end - start) / TICK_MINUTES + 1 },
    (_value, index) => minutesToTime(start + index * TICK_MINUTES),
  );
}

export function groupExamsByGrade(entries) {
  return GRADES.map((grade) => ({
    grade,
    entries: entries.filter((entry) => entry.grades.includes(grade)),
  }));
}

function groupConcurrentExams(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const key = `${entry.date}|${entry.callTime}|${entry.startTime}`;
    if (!groups.has(key)) {
      groups.set(key, {
        date: entry.date,
        callTime: entry.callTime,
        startTime: entry.startTime,
        endTime: entry.endTime,
        exams: [],
      });
    }
    const group = groups.get(key);
    if (timeToMinutes(entry.endTime) > timeToMinutes(group.endTime)) group.endTime = entry.endTime;
    group.exams.push(entry);
  }
  return [...groups.values()];
}

function renderExamEvent(group, range) {
  const theme = subjectTheme(group.exams[0].subject);
  const startRow = (timeToMinutes(group.callTime) - timeToMinutes(range.startTime)) / TICK_MINUTES + 1;
  const endRow = (timeToMinutes(group.endTime) - timeToMinutes(range.startTime)) / TICK_MINUTES + 1;
  if (!Number.isInteger(startRow) || !Number.isInteger(endRow) || startRow < 1) {
    throw new Error(`Giờ kiểm tra không nằm trên trục thời gian: ${group.callTime}–${group.endTime}`);
  }

  return `<article
    class="lesson exam-lesson${group.exams.length > 1 ? " exam-lesson--concurrent" : ""}"
    style="--subject-color:${theme.color};--subject-soft:${theme.soft};grid-row:${startRow}/${endRow}"
  >
    <div class="exam-prestart-band" aria-hidden="true"></div>
    <div class="exam-lesson-content">
      ${group.exams.map((exam) => `<div class="exam-lesson-subject">
        <h3>${escapeHtml(exam.subject)}</h3>
        <p>${escapeHtml(exam.startTime)} - ${escapeHtml(exam.endTime)} / <span class="exam-duration">${exam.duration} Phút</span></p>
      </div>`).join("")}
    </div>
  </article>`;
}

function renderTimeline(range, entries, dates) {
  const ticks = generateTimeTicks(range.startTime, range.endTime);
  const tickCount = ticks.length - 1;
  const timelineHeight = tickCount * TICK_HEIGHT;
  const groups = groupConcurrentExams(entries.filter((entry) => (
    timeToMinutes(entry.callTime) >= timeToMinutes(range.startTime)
    && timeToMinutes(entry.endTime) <= timeToMinutes(range.endTime)
  )));

  return `<section class="exam-session-timeline" aria-label="${escapeHtml(range.label)}">
    <div class="exam-session-heading">
      <h3>${escapeHtml(range.label)}</h3>
      <span>${escapeHtml(range.startTime)}–${escapeHtml(range.endTime)}</span>
    </div>
    <div class="exam-board">
      <table class="grid exam-timeline-table" style="--exam-tick-height:${TICK_HEIGHT}px;--exam-tick-count:${tickCount};--exam-timeline-height:${timelineHeight}px">
        <thead><tr>
          <th scope="col">Thời gian</th>
          ${dates.map((date) => `<th scope="col" data-exam-date="${date.date}"><strong>${escapeHtml(date.weekday)}</strong><small>${escapeHtml(date.dateLabel)}</small></th>`).join("")}
        </tr></thead>
        <tbody><tr>
          <td class="exam-time-axis">${ticks.map((tick, index) => `<span class="exam-time-tick${index === 0 ? " is-start" : ""}${index === tickCount ? " is-end" : ""}" style="top:${index * TICK_HEIGHT}px">${tick}</span>`).join("")}</td>
          ${dates.map((date) => {
            const dateGroups = groups.filter((group) => group.date === date.date);
            return `<td class="exam-date-cell" data-exam-date="${date.date}"><div class="exam-day-lane">${
              dateGroups.map((group) => renderExamEvent(group, range)).join("")
            }</div></td>`;
          }).join("")}
        </tr></tbody>
      </table>
    </div>
  </section>`;
}

function renderGradePanel(grade, entries, dates, selected) {
  const selectedDate = dates.find((date) => entries.some((entry) => entry.date === date.date))?.date
    || dates[0]?.date;
  const datePicker = `<label class="exam-mobile-date-picker">
    <span>Ngày kiểm tra</span>
    <select data-exam-date-picker aria-label="Chọn ngày kiểm tra khối ${grade}">
      ${dates.map((date) => `<option value="${date.date}"${date.date === selectedDate ? " selected" : ""}>${escapeHtml(date.weekday)} · ${escapeHtml(date.dateLabel)}</option>`).join("")}
    </select>
  </label>`;
  const timelines = TIMELINES
    .filter((range) => entries.some((entry) => (
      timeToMinutes(entry.callTime) >= timeToMinutes(range.startTime)
      && timeToMinutes(entry.endTime) <= timeToMinutes(range.endTime)
    )))
    .map((range) => renderTimeline(range, entries, dates))
    .join("");

  return `<section
    id="exam-grade-panel-${grade}"
    class="exam-grade-panel"
    role="tabpanel"
    aria-labelledby="exam-grade-tab-${grade}"
    ${selected ? "" : "hidden"}
  >${datePicker}${timelines}</section>`;
}

export function renderExamSchedule(entries) {
  const dates = [...new Map(entries.map((entry) => [
    entry.date,
    {
      date: entry.date,
      dateLabel: entry.date.split("-").reverse().join("/"),
      weekday: entry.weekday,
    },
  ])).values()];
  const grades = groupExamsByGrade(entries);
  const tabs = grades.map(({ grade }, index) => `<button
    id="exam-grade-tab-${grade}"
    type="button"
    role="tab"
    aria-selected="${index === 0}"
    aria-controls="exam-grade-panel-${grade}"
    tabindex="${index === 0 ? "0" : "-1"}"
    class="${index === 0 ? "active" : ""}"
    data-exam-grade="${grade}"
  >Khối ${grade}</button>`).join("");
  const panels = grades.map(({ grade, entries: gradeEntries }, index) =>
    renderGradePanel(grade, gradeEntries, dates, index === 0)).join("");

  return `<div class="exam-toolbar">
    <div class="view-switch exam-grade-tabs" role="tablist" aria-label="Chọn khối lớp">${tabs}</div>
    <p class="exam-time-legend"><span aria-hidden="true"></span>15 phút chuẩn bị trước giờ thi</p>
  </div>${panels}`;
}

function activateGradeTab(tabs, selectedIndex, focus = false) {
  tabs.forEach((tab, index) => {
    const selected = index === selectedIndex;
    tab.classList.toggle("active", selected);
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden = !selected;
    if (selected && focus) tab.focus();
  });
}

function initializeExamSchedule() {
  const root = document.querySelector(".exam-schedule");
  if (!root) return;
  const view = root.querySelector("[data-exam-grade-view]");
  if (!view) throw new Error("Không tìm thấy vùng hiển thị lịch kiểm tra.");

  view.innerHTML = renderExamSchedule(EXAMS);
  const tabs = [...view.querySelectorAll('[role="tab"]')];
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateGradeTab(tabs, index));
    tab.addEventListener("keydown", (event) => {
      const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      const target = event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : (index + direction + tabs.length) % tabs.length;
      if (!direction && event.key !== "Home" && event.key !== "End") return;
      event.preventDefault();
      activateGradeTab(tabs, target, true);
    });
  });

  const mobileLayout = window.matchMedia("(max-width: 1200px)");
  view.querySelectorAll(".exam-grade-panel").forEach((panel) => {
    const datePicker = panel.querySelector("[data-exam-date-picker]");
    if (!datePicker) throw new Error("Không tìm thấy bộ chọn ngày kiểm tra.");
    const updateVisibleDate = () => {
      panel.querySelectorAll("[data-exam-date]").forEach((cell) => {
        cell.hidden = mobileLayout.matches && cell.dataset.examDate !== datePicker.value;
      });
    };
    datePicker.addEventListener("change", updateVisibleDate);
    mobileLayout.addEventListener("change", updateVisibleDate);
    updateVisibleDate();
  });
}

if (typeof document !== "undefined") initializeExamSchedule();
