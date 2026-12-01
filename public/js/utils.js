const LESSONS_CACHE_KEY = "tkb-lessons-cache";

function resolveDefaultDay(date = new Date(), allowedDays = []) {
  const candidate = new Date(date);
  if (candidate.getHours() >= 18) candidate.setDate(candidate.getDate() + 1);

  const day = candidate.getDay();
  const sundayOptions = ["Chủ nhật", "CN"];
  const names = [
    "Chủ nhật",
    "Thứ 2",
    "Thứ 3",
    "Thứ 4",
    "Thứ 5",
    "Thứ 6",
    "Thứ 7",
  ];

  const preferred = day === 0 ? sundayOptions.find((value) => allowedDays.includes(value)) || "CN" : names[day] || "Thứ 2";

  if (!allowedDays.length) return preferred;
  if (allowedDays.includes(preferred)) return preferred;

  const fallback = allowedDays.find((value) => value.toLowerCase() === preferred.toLowerCase()) || allowedDays[0];
  return fallback;
}

async function requestJSON(url, options = {}) {
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers = {
    ...(options.body && !isFormData ? { "Content-Type": "application/json" } : {}),
    ...options.headers,
  };
  const response = await fetch(url, {
    ...options,
    cache: options.cache || "no-store",
    headers,
  });
  let data;
  try {
    data = await response.json();
  } catch {
    if (response.ok) throw new Error("Phản hồi từ máy chủ không hợp lệ.");
    data = null;
  }
  if (!response.ok) throw new Error(data?.error || `Lỗi máy chủ (${response.status}).`);
  return data;
}

function clearCachedLessons() {
  try {
    localStorage.removeItem(LESSONS_CACHE_KEY);
  } catch {}
}

export { clearCachedLessons, requestJSON, resolveDefaultDay };
export default resolveDefaultDay;
