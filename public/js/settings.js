const FILTER_STORAGE_KEY = "tkb-filters";
const NOTIFICATION_STORAGE_KEY = "tkb-notifications";
const MODE_LABEL = {
  lop: "Lớp",
  giao_vien: "Giáo viên",
  ho_va_ten: "Học sinh",
};

const $ = (id) => document.getElementById(id);
let availableFilters = {};

function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "{}");
  } catch (_err) {
    return {};
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_err) {}
}

async function fetchJSON(url) {
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Lỗi máy chủ");
  return data;
}

function currentFilterSettings() {
  const saved = readStorage(FILTER_STORAGE_KEY);
  return {
    mode: MODE_LABEL[saved.mode] ? saved.mode : "lop",
    entityByMode: saved.entityByMode || {},
    buoi: saved.buoi || "",
    q: saved.q || "",
  };
}

function fillSelect(element, values, placeholder) {
  element.innerHTML = "";
  if (placeholder) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = placeholder;
    element.append(option);
  }
  for (const value of values) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    element.append(option);
  }
}

function updateEntityControl(value) {
  const mode = $("default-mode").value;
  const values = availableFilters[mode] || [];
  $("default-entity-label").textContent = MODE_LABEL[mode];
  const control = $("default-entity-control");
  if (mode === "ho_va_ten") {
    control.innerHTML = `<input id="default-entity" type="search" list="student-names" placeholder="Gõ tên học sinh..." autocomplete="on" />
      <datalist id="student-names"></datalist>`;
    const datalist = $("student-names");
    for (const name of values) {
      const option = document.createElement("option");
      option.value = name;
      datalist.append(option);
    }
  } else {
    control.innerHTML = `<select id="default-entity"></select>`;
    fillSelect($("default-entity"), values, `Vui lòng chọn ${MODE_LABEL[mode].toLowerCase()}`);
  }
  $("default-entity").value = value || "";
}

function loadFilterForm() {
  const saved = currentFilterSettings();
  const studentModeOption = $("default-mode").querySelector('option[value="ho_va_ten"]');
  const hasStudents = (availableFilters.ho_va_ten || []).length > 0;
  studentModeOption.hidden = !hasStudents;
  studentModeOption.disabled = !hasStudents;

  if (!hasStudents && saved.mode === "ho_va_ten") {
    saved.mode = "lop";
    const classes = availableFilters.lop || [];
    saved.entityByMode.lop = classes[0] || "";
    writeStorage(FILTER_STORAGE_KEY, saved);
  }

  $("default-mode").value = saved.mode;
  updateEntityControl(saved.entityByMode[saved.mode] || "");
  fillSelect($("default-buoi"), availableFilters.buoi || [], "Cả ngày");
  $("default-buoi").value = (availableFilters.buoi || []).includes(saved.buoi) ? saved.buoi : "";
  $("default-q").value = saved.q;
}

function loadNotificationForm() {
  const saved = readStorage(NOTIFICATION_STORAGE_KEY);
  $("notify-tomorrow").checked = Boolean(saved.tomorrow);
  $("notify-tomorrow-time").value = saved.tomorrowTime || "20:00";
  $("notify-afternoon").checked = Boolean(saved.afternoon);
  $("notify-afternoon-time").value = saved.afternoonTime || "11:00";
  updateNotificationStatus();
}

function updateNotificationStatus() {
  const status = $("notification-status");
  if (!("Notification" in window)) {
    status.textContent = "Trình duyệt này không hỗ trợ thông báo.";
  } else if (Notification.permission === "denied") {
    status.textContent = "Thông báo đang bị chặn trong cài đặt trình duyệt.";
  } else if (Notification.permission === "granted") {
    status.textContent = "Đã bật thông báo. Ứng dụng cần được mở để gửi đúng giờ.";
  } else {
    status.textContent = "Ứng dụng cần được mở để gửi thông báo đúng giờ.";
  }
}

async function requestNotificationPermission() {
  if (!("Notification" in window)) {
    updateNotificationStatus();
    return false;
  }
  const permission = await Notification.requestPermission();
  updateNotificationStatus();
  if (permission !== "granted") {
    $("notify-tomorrow").checked = false;
    $("notify-afternoon").checked = false;
    return false;
  }
  return true;
}

async function saveSettings() {
  const filters = currentFilterSettings();
  const mode = $("default-mode").value;
  filters.mode = mode;
  filters.entityByMode[mode] = $("default-entity").value.trim();
  filters.buoi = $("default-buoi").value;
  filters.q = $("default-q").value.trim();
  writeStorage(FILTER_STORAGE_KEY, filters);

  if ($("notify-tomorrow").checked || $("notify-afternoon").checked) {
    const granted = await requestNotificationPermission();
    if (!granted) return false;
  }
  writeStorage(NOTIFICATION_STORAGE_KEY, {
    tomorrow: $("notify-tomorrow").checked,
    tomorrowTime: $("notify-tomorrow-time").value || "20:00",
    afternoon: $("notify-afternoon").checked,
    afternoonTime: $("notify-afternoon-time").value || "11:00",
  });
  $("saved-message").hidden = false;
  window.location.href = "/";
}

function cancelSettings() {
  window.location.href = "/";
}

function resetSettings() {
  localStorage.removeItem(FILTER_STORAGE_KEY);
  localStorage.removeItem(NOTIFICATION_STORAGE_KEY);
  loadFilterForm();
  loadNotificationForm();
  $("saved-message").hidden = false;
  $("saved-message").textContent = "Đã khôi phục cài đặt mặc định.";
}

$("default-mode").addEventListener("change", () => {
  const saved = currentFilterSettings();
  updateEntityControl(saved.entityByMode[$("default-mode").value] || "");
});
$("enable-notifications").addEventListener("click", requestNotificationPermission);
$("save-settings").addEventListener("click", saveSettings);
$("cancel-settings").addEventListener("click", cancelSettings);
$("reset-settings").addEventListener("click", resetSettings);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}

(async function init() {
  try {
    availableFilters = await fetchJSON("/api/filters");
    loadFilterForm();
    loadNotificationForm();
  } catch (error) {
    $("saved-message").hidden = false;
    $("saved-message").textContent = error.message;
  }
})();
