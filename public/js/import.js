import { clearCachedLessons, requestJSON as fetchJSON } from "./utils.js?v=__ASSET_VERSION__";

const $ = (id) => document.getElementById(id);
const SCHOOL_IMPORT_CACHE_KEY = "tkb-school-import-cache";

function localDateInputValue(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const fileEl = $("file");
let pendingImportFile;
const importPreviewForm = $("import-preview-form");
const importPreviewStatus = $("import-preview-status");
const confirmImportBtn = $("confirm-import");
const effectiveDateInput = $("import-effective-date");
const previewExcelButton = $("preview-excel-import");
const importNotice = $("import-notice");
const importStatus = $("import-status");
const importWarning = $("import-warning");
let hasValidImportPreview = false;
let excelPreviewRequestId = 0;
let schoolPreviewRequestId = 0;
let isExcelPreviewLoading = false;
let isSchoolPreviewLoading = false;
if (effectiveDateInput) effectiveDateInput.value = localDateInputValue();

function updateImportNotice() {
  importNotice.hidden = importStatus.hidden && importWarning.hidden;
}

function setImportStatus(source, message, isError = false) {
  if (source !== importSourceSelect.value) return;
  importStatus.textContent = message;
  importStatus.hidden = !message;
  importStatus.classList.toggle("error", isError);
  importStatus.classList.remove("success");
  importNotice.classList.remove("success");
  updateImportNotice();
}

function invalidateImportPreview() {
  excelPreviewRequestId += 1;
  schoolPreviewRequestId += 1;
  isExcelPreviewLoading = false;
  isSchoolPreviewLoading = false;
  hasValidImportPreview = false;
  confirmImportBtn.disabled = true;
  importPreviewForm.hidden = true;
  importWarning.hidden = true;
  updateImportNotice();
}

function renderImportPreview(preview, effectiveDate) {
  const summary = $("import-preview-summary");
  const effectiveDateSummary = $("import-preview-effective-date");
  const sample = $("import-preview-sample");
  const sourceName = preview.filename
    || `${preview.version.label} (${preview.version.id})`;
  if (summary) {
    summary.textContent = `Dữ liệu ${sourceName} có ${preview.rowCount} dòng.`;
  }
  if (effectiveDateSummary) {
    const date = preview.version?.effectiveDate || effectiveDate;
    const formattedDate = date
      ? new Date(`${date}T00:00:00`).toLocaleDateString("vi-VN")
      : preview.version?.date;
    effectiveDateSummary.textContent = formattedDate ? `Ngày áp dụng: ${formattedDate}.` : "";
  }
  if (sample) {
    sample.replaceChildren();
    for (const lesson of preview.sample) {
      const row = document.createElement("tr");
      for (const value of [lesson.thu, lesson.buoi, lesson.tiet, lesson.lop, lesson.mon_hoc]) {
        const cell = document.createElement("td");
        cell.textContent = value || "—";
        row.append(cell);
      }
      sample.append(row);
    }
  }
}

fileEl?.addEventListener("change", () => {
  pendingImportFile = fileEl.files[0] || null;
  invalidateImportPreview();
  updateImportSourceControls();
  setImportStatus("excel", "");
});

previewExcelButton?.addEventListener("click", async () => {
  if (!pendingImportFile) {
    setImportStatus("excel", "Vui lòng chọn file Excel/CSV.");
    return;
  }
  if (!effectiveDateInput.reportValidity()) return;

  invalidateImportPreview();
  const requestId = ++excelPreviewRequestId;
  const file = pendingImportFile;
  const effectiveDate = effectiveDateInput.value;
  isExcelPreviewLoading = true;
  updateImportSourceControls();
  setImportStatus("excel", "Đang phân tích file để xem trước…");
  const body = new FormData();
  body.append("file", file);
  try {
    const preview = await fetchJSON("/api/import/preview", { method: "POST", body });
    if (requestId !== excelPreviewRequestId
      || importSourceSelect.value !== "excel"
      || pendingImportFile !== file
      || effectiveDateInput.value !== effectiveDate) return;
    renderImportPreview(preview, effectiveDate);
    importPreviewStatus.textContent = "";
    hasValidImportPreview = true;
    confirmImportBtn.disabled = false;
    importPreviewForm.hidden = false;
    setImportStatus("excel", "");
    importWarning.hidden = false;
    updateImportNotice();
  } catch (error) {
    if (requestId === excelPreviewRequestId) setImportStatus("excel", error.message, true);
  } finally {
    if (requestId === excelPreviewRequestId) {
      isExcelPreviewLoading = false;
      updateImportSourceControls();
    }
  }
});

const importSourceSelect = $("import-source");
const importSourceTabs = [
  { button: $("json-import-tab"), panel: $("json-import-source"), value: "json" },
  { button: $("excel-import-tab"), panel: $("excel-import-source"), value: "excel" },
].filter((tab) => tab.button && tab.panel);
const schoolDataUrl = $("school-data-url");
const reloadSchoolVersionsButton = $("reload-school-versions");
const schoolVersionSelect = $("school-version");
const loadSchoolPreviewButton = $("load-school-preview");
let currentSchoolPreview;
let isSchoolVersionsLoading = false;
let schoolVersionsRequestId = 0;

function readSchoolImportCache() {
  try {
    const cache = JSON.parse(localStorage.getItem(SCHOOL_IMPORT_CACHE_KEY) || "null");
    if (!cache || typeof cache.baseUrl !== "string" || !Array.isArray(cache.versions)
      || !cache.versions.every((version) =>
        version && typeof version.id === "string"
        && typeof version.label === "string"
        && typeof version.date === "string"
      )) return null;
    return cache;
  } catch {
    return null;
  }
}

function saveSchoolImportCache(baseUrl, versions, selectedVersion = "") {
  try {
    localStorage.setItem(SCHOOL_IMPORT_CACHE_KEY, JSON.stringify({
      baseUrl,
      versions,
      selectedVersion,
    }));
  } catch {
    return;
  }
}

function renderSchoolVersions(versions, selectedVersion = "") {
  if (!schoolVersionSelect) return;
  const selected = versions.find((version) => version.id === selectedVersion)
    || versions.find((version) => version.default)
    || versions[0];
  schoolVersionSelect.replaceChildren();
  for (const version of versions) {
    const option = document.createElement("option");
    option.value = version.id;
    option.textContent = `${version.label} (${version.id}) · ${version.date}`;
    option.selected = version === selected;
    schoolVersionSelect.append(option);
  }
  schoolVersionSelect.disabled = versions.length === 0;
}

function restoreSchoolImportCache() {
  if (!schoolDataUrl || !schoolVersionSelect) return;
  const cache = readSchoolImportCache();
  if (!cache || !cache.baseUrl.trim()) return;
  schoolDataUrl.value = cache.baseUrl;
  renderSchoolVersions(cache.versions, cache.selectedVersion);
}

function updateImportSourceControls() {
  if (!importSourceSelect || !schoolVersionSelect || !schoolDataUrl) return;
  if (previewExcelButton) {
    previewExcelButton.disabled = importSourceSelect.value !== "excel"
      || !pendingImportFile
      || isExcelPreviewLoading;
  }
  if (loadSchoolPreviewButton) {
    loadSchoolPreviewButton.disabled =
      importSourceSelect.value !== "json"
      || !schoolVersionSelect.value
      || schoolVersionSelect.disabled
      || isSchoolPreviewLoading
      || isSchoolVersionsLoading;
  }
  if (reloadSchoolVersionsButton) {
    reloadSchoolVersionsButton.disabled =
      importSourceSelect.value !== "json"
      || !schoolDataUrl.value.trim()
      || isSchoolVersionsLoading;
  }
}

function setImportSource(source, focusTab = false) {
  importSourceSelect.value = source;
  for (const tab of importSourceTabs) {
    const selected = tab.value === source;
    tab.button.setAttribute("aria-selected", String(selected));
    tab.button.tabIndex = selected ? 0 : -1;
    tab.panel.hidden = !selected;
    if (selected && focusTab) tab.button.focus();
  }
  importSourceSelect.dispatchEvent(new Event("change"));
}

for (const [index, tab] of importSourceTabs.entries()) {
  tab.button.addEventListener("click", () => setImportSource(tab.value));
  tab.button.addEventListener("keydown", (event) => {
    const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const targetIndex = event.key === "Home"
      ? 0
      : event.key === "End"
        ? importSourceTabs.length - 1
        : (index + direction + importSourceTabs.length) % importSourceTabs.length;
    if (direction || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setImportSource(importSourceTabs[targetIndex].value, true);
    }
  });
}

if (window.location.pathname === "/import") {
  const importUrl = new URL(window.location.href);
  if (importUrl.search) {
    importUrl.search = "";
    window.history.replaceState({}, "", importUrl);
  }
  setImportSource("json");
  if (schoolDataUrl) schoolDataUrl.focus();
}

$("back-import-options")?.addEventListener("click", () => {
  const homeUrl = new URL("/", window.location.origin);
  window.history.replaceState({}, "", homeUrl);
  window.location.assign(homeUrl);
});
importSourceSelect?.addEventListener("change", () => {
  invalidateSchoolPreview();
  setImportStatus(importSourceSelect.value, "");
  updateImportSourceControls();
});

function invalidateSchoolPreview() {
  currentSchoolPreview = null;
  invalidateImportPreview();
  setImportStatus("json", "");
}

schoolVersionSelect?.addEventListener("change", () => {
  invalidateSchoolPreview();
  updateImportSourceControls();
  const cache = readSchoolImportCache();
  if (cache?.baseUrl === schoolDataUrl.value.trim()) {
    saveSchoolImportCache(cache.baseUrl, cache.versions, schoolVersionSelect.value);
  }
});
effectiveDateInput?.addEventListener("change", () => {
  invalidateImportPreview();
  updateImportSourceControls();
});
schoolDataUrl?.addEventListener("input", () => {
  schoolVersionsRequestId += 1;
  isSchoolVersionsLoading = false;
  invalidateSchoolPreview();
  const cache = readSchoolImportCache();
  if (cache?.baseUrl === schoolDataUrl.value.trim()) {
    renderSchoolVersions(cache.versions, cache.selectedVersion);
  } else {
    schoolVersionSelect.replaceChildren(new Option("Nhập URL để tải phiên bản", ""));
    schoolVersionSelect.disabled = true;
  }
  updateImportSourceControls();
  setImportStatus("json", schoolDataUrl.value.trim()
    ? "Nhấn Enter hoặc rời khỏi ô URL để tải danh sách phiên bản."
    : "Nhập URL dữ liệu của trường.");
});

async function loadSchoolVersions() {
  const baseUrl = schoolDataUrl.value.trim();
  if (!baseUrl) {
    schoolVersionSelect.replaceChildren(new Option("Nhập URL để tải phiên bản", ""));
    schoolVersionSelect.disabled = true;
    updateImportSourceControls();
    setImportStatus("json", "Nhập URL dữ liệu của trường.");
    return;
  }
  const requestId = ++schoolVersionsRequestId;
  schoolVersionSelect.disabled = true;
  isSchoolVersionsLoading = true;
  updateImportSourceControls();
  setImportStatus("json", "Đang tải danh sách phiên bản…");
  try {
    const { versions } = await fetchJSON(
      `/api/import/versions?baseUrl=${encodeURIComponent(baseUrl)}`
    );
    if (requestId !== schoolVersionsRequestId || schoolDataUrl.value.trim() !== baseUrl) return;
    renderSchoolVersions(versions);
    saveSchoolImportCache(baseUrl, versions, schoolVersionSelect.value);
    setImportStatus("json", "");
  } catch (error) {
    if (requestId !== schoolVersionsRequestId || schoolDataUrl.value.trim() !== baseUrl) return;
    const cache = readSchoolImportCache();
    if (cache?.baseUrl === baseUrl) {
      renderSchoolVersions(cache.versions, cache.selectedVersion);
    } else {
      schoolVersionSelect.replaceChildren(new Option("Không tải được phiên bản", ""));
      schoolVersionSelect.disabled = true;
    }
    setImportStatus("json", error.message, true);
  } finally {
    if (requestId === schoolVersionsRequestId) {
      isSchoolVersionsLoading = false;
      updateImportSourceControls();
    }
  }
}

schoolDataUrl?.addEventListener("change", loadSchoolVersions);
reloadSchoolVersionsButton?.addEventListener("click", loadSchoolVersions);
schoolDataUrl?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    loadSchoolVersions();
  }
});

restoreSchoolImportCache();

loadSchoolPreviewButton?.addEventListener("click", async () => {
  const baseUrl = schoolDataUrl.value.trim();
  const version = schoolVersionSelect.value;
  currentSchoolPreview = null;
  invalidateImportPreview();
  const requestId = ++schoolPreviewRequestId;
  isSchoolPreviewLoading = true;
  updateImportSourceControls();
  setImportStatus("json", "Đang tải và kiểm tra dữ liệu…");
  try {
    const preview = await fetchJSON(
      `/api/import/preview?baseUrl=${encodeURIComponent(baseUrl)}&version=${encodeURIComponent(version)}`
    );
    if (requestId !== schoolPreviewRequestId
      || importSourceSelect.value !== "json"
      || schoolDataUrl.value.trim() !== baseUrl
      || schoolVersionSelect.value !== version) return;
    currentSchoolPreview = preview;
    renderImportPreview(currentSchoolPreview, currentSchoolPreview.version.effectiveDate);
    setImportStatus("json", "");
    importPreviewStatus.textContent = "";
    hasValidImportPreview = true;
    confirmImportBtn.disabled = false;
    importPreviewForm.hidden = false;
    importWarning.hidden = false;
    updateImportNotice();
  } catch (error) {
    if (requestId === schoolPreviewRequestId) setImportStatus("json", error.message, true);
  } finally {
    if (requestId === schoolPreviewRequestId) {
      isSchoolPreviewLoading = false;
      updateImportSourceControls();
    }
  }
});

if (importPreviewForm && importPreviewStatus && confirmImportBtn && effectiveDateInput) {
  importPreviewForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!hasValidImportPreview || (!pendingImportFile && !currentSchoolPreview)) {
      importPreviewStatus.textContent = "Không còn file để nhập. Vui lòng chọn lại file.";
      return;
    }
    importPreviewStatus.textContent = "Đang thay thế dữ liệu…";
    confirmImportBtn.disabled = true;
    try {
      let result;
      if (currentSchoolPreview) {
        result = await fetchJSON("/api/import/json", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            baseUrl: schoolDataUrl.value,
            version: currentSchoolPreview.version.id,
          }),
        });
      } else {
        const body = new FormData();
        body.append("file", pendingImportFile);
        body.append("effectiveDate", effectiveDateInput.value);
        result = await fetchJSON("/api/import", { method: "POST", body });
      }
      clearCachedLessons();
      invalidateImportPreview();
      $("import-inputs").hidden = true;
      confirmImportBtn.hidden = true;
      setImportStatus(importSourceSelect.value, result.message || "Nhập dữ liệu thành công.");
      importStatus.classList.add("success");
      importNotice.classList.add("success");
    } catch (error) {
      importPreviewStatus.textContent = error.message;
    } finally {
      confirmImportBtn.disabled = !hasValidImportPreview;
    }
  });
}

