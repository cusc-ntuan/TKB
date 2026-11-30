const $ = (id) => document.getElementById(id);
const detailCache = new Map();
const statusLabels = {
  present: "Có mặt",
  absent: "Vắng",
  late: "Đi trễ",
  excused: "Vắng có phép",
};

async function requestJSON(url) {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Không thể hoàn tất yêu cầu.");
  return data;
}

function setStatus(message, isError = false) {
  const status = $("overview-status");
  status.textContent = message;
  status.classList.toggle("error", isError);
  status.classList.toggle("success", Boolean(message) && !isError);
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderSummary(summary) {
  const metrics = [
    ["Học sinh", summary.totalStudents],
    ["Tiết học", summary.totalLessons],
    ["Buổi đã điểm danh", summary.totalAttendance],
    ["Có mặt", summary.present],
    ["Vắng", summary.absent],
    ["Đi trễ", summary.late],
    ["Vắng có phép", summary.excused],
  ];
  const container = $("overview-summary");
  container.replaceChildren(...metrics.map(([label, value]) => {
    const card = makeElement("div", "admin-summary-card");
    card.append(makeElement("span", "", label), makeElement("strong", "", String(value)));
    return card;
  }));
}

function makeTable(headers, rows, emptyMessage) {
  const wrapper = makeElement("div", "admin-table-wrap");
  if (!rows.length) {
    wrapper.append(makeElement("p", "manage-muted admin-empty", emptyMessage));
    return wrapper;
  }
  const table = makeElement("table", "admin-details-table");
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");
  for (const header of headers) headerRow.append(makeElement("th", "", header));
  head.append(headerRow);
  const body = document.createElement("tbody");
  for (const row of rows) {
    const tableRow = document.createElement("tr");
    for (const cell of row) tableRow.append(makeElement("td", "", cell || "—"));
    body.append(tableRow);
  }
  table.append(head, body);
  wrapper.append(table);
  return wrapper;
}

function renderDetails(container, details) {
  const { student, totals, lessons, records } = details;
  const fragment = document.createDocumentFragment();
  fragment.append(makeElement("h4", "", "Thời khóa biểu"));
  fragment.append(makeTable(
    ["Thứ", "Buổi", "Tiết / giờ", "Môn học", "Loại tiết", "Giáo viên", "Phòng", "Ghi chú"],
    lessons.map((lesson) => [
      lesson.thu,
      lesson.buoi,
      lesson.buoi === "Tối"
        ? [lesson.gio_bat_dau, lesson.gio_ket_thuc].filter(Boolean).join("–")
        : `Tiết ${lesson.tiet}`,
      lesson.mon_hoc,
      lesson.loai_tiet,
      lesson.giao_vien,
      lesson.phong_hoc,
      lesson.ghi_chu,
    ]),
    "Học sinh chưa có thời khóa biểu."
  ));
  fragment.append(makeElement("h4", "", `Điểm danh · ${totals.total} buổi`));
  const attendanceTotals = makeElement("p", "admin-attendance-totals",
    `Có mặt ${totals.present} · Vắng ${totals.absent} · Đi trễ ${totals.late} · Vắng có phép ${totals.excused}`);
  fragment.append(attendanceTotals);
  fragment.append(makeTable(
    ["Ngày", "Buổi", "Trạng thái", "Ghi chú"],
    records.map((record) => [
      record.date,
      record.session,
      statusLabels[record.status] || record.status,
      record.note,
    ]),
    "Chưa có dữ liệu điểm danh."
  ));
  container.replaceChildren(fragment);
  container.setAttribute("aria-label", `Chi tiết ${student.ho_va_ten}, lớp ${student.lop}`);
}

function renderStudents(students) {
  const list = $("student-overview");
  detailCache.clear();
  list.replaceChildren();
  if (!students.length) {
    list.append(makeElement("p", "manage-muted", "Chưa có học sinh nào được thêm thủ công."));
    return;
  }

  for (const student of students) {
    const card = makeElement("article", "admin-student-card");
    const heading = makeElement("div", "admin-student-heading");
    const info = makeElement("div");
    info.append(
      makeElement("h3", "", student.ho_va_ten),
      makeElement("p", "manage-muted", `Lớp ${student.lop}`)
    );
    const counts = makeElement("p", "admin-student-counts",
      `${student.lessons} tiết học · ${student.attendance} buổi điểm danh`);
    const button = makeElement("button", "secondary-button", "Xem chi tiết");
    button.type = "button";
    button.dataset.studentId = String(student.id);
    button.setAttribute("aria-expanded", "false");
    heading.append(info, counts, button);
    const details = makeElement("div", "admin-student-details");
    details.hidden = true;
    card.append(heading, details);
    list.append(card);
  }
}

async function loadOverview() {
  const button = $("refresh-overview");
  button.disabled = true;
  setStatus("Đang tải thống kê...");
  $("overview-summary").replaceChildren();
  $("student-overview").replaceChildren(makeElement("p", "manage-muted", "Đang tải danh sách học sinh..."));
  try {
    const result = await requestJSON("/api/manage/students");
    renderSummary(result.summary);
    renderStudents(result.students);
    setStatus("");
  } catch (error) {
    setStatus(error.message, true);
    $("student-overview").replaceChildren(makeElement("p", "manage-muted", "Không thể tải danh sách học sinh."));
  } finally {
    button.disabled = false;
  }
}

$("refresh-overview").addEventListener("click", loadOverview);

$("student-overview").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-student-id]");
  if (!button) return;
  const details = button.closest(".admin-student-card").querySelector(".admin-student-details");
  const isExpanded = button.getAttribute("aria-expanded") === "true";
  details.hidden = isExpanded;
  button.setAttribute("aria-expanded", String(!isExpanded));
  button.textContent = isExpanded ? "Xem chi tiết" : "Ẩn chi tiết";
  if (isExpanded || detailCache.has(button.dataset.studentId)) return;

  button.disabled = true;
  details.replaceChildren(makeElement("p", "manage-muted", "Đang tải chi tiết..."));
  try {
    const result = await requestJSON(`/api/manage/students/${encodeURIComponent(button.dataset.studentId)}`);
    detailCache.set(button.dataset.studentId, result);
    renderDetails(details, result);
  } catch (error) {
    details.replaceChildren(makeElement("p", "manage-status error", error.message));
  } finally {
    button.disabled = false;
  }
});

loadOverview();
