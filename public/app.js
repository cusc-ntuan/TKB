const DAY_ORDER = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật", "CN"];
const MODE_LABEL = {
  lop: "Lớp",
  giao_vien: "Giáo viên",
  phong_hoc: "Phòng học",
  ho_va_ten: "Học sinh",
};

const PALETTE = [
  "#0f6e62", "#c45c26", "#1d4ed8", "#7c3aed", "#be185d",
  "#0f766e", "#b45309", "#0369a1", "#4d7c0f", "#9f1239",
];

const state = {
  mode: "lop",
  filters: null,
  lessons: [],
};

const $ = (id) => document.getElementById(id);

const uploadPage = window.location.pathname === "/upload";
$("file").closest(".upload").hidden = !uploadPage;

function dayRank(value) {
  const i = DAY_ORDER.findIndex((d) => d.toLowerCase() === String(value).toLowerCase());
  return i === -1 ? 99 : i;
}

function periodRank(value) {
  const n = parseInt(String(value).replace(/[^\d]/g, ""), 10);
  return Number.isNaN(n) ? 99 : n;
}

function colorFor(name) {
  let h = 0;
  for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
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
  const first = document.createElement("option");
  first.value = "";
  first.textContent = placeholder;
  el.append(first);
  for (const value of values) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = value;
    el.append(opt);
  }
  if (values.includes(current)) el.value = current;
}

async function fetchJSON(url, options) {
  const res = await fetch(url, options);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Lỗi máy chủ");
  return data;
}

function showFlash(message, isError = false) {
  const el = $("flash");
  el.hidden = !message;
  el.textContent = message;
  el.classList.toggle("error", isError);
}

async function loadStats() {
  const s = await fetchJSON("/api/stats");
  $("stats").innerHTML = [
    ["Tiết học", s.total],
    ["Lớp", s.lop],
    ["Giáo viên", s.giao_vien],
    ["Phòng", s.phong_hoc],
  ]
    .map(([label, n]) => `<div class="stat"><b>${escapeHtml(n)}</b><span>${escapeHtml(label)}</span></div>`)
    .join("");
}

async function loadFilters() {
  state.filters = await fetchJSON("/api/filters");
  fillSelect($("buoi"), state.filters.buoi, "Cả ngày");
  updateEntitySelect();
}

function updateEntitySelect() {
  $("entity-label").textContent = MODE_LABEL[state.mode];
  const values = state.filters?.[state.mode] || [];
  fillSelect($("entity"), values, `Tất cả ${MODE_LABEL[state.mode].toLowerCase()}`);
}

async function loadLessons() {
  const params = new URLSearchParams();
  const entity = $("entity").value;
  const buoi = $("buoi").value;
  const q = $("q").value.trim();
  if (entity) params.set(state.mode, entity);
  if (buoi) params.set("buoi", buoi);
  if (q) params.set("q", q);
  state.lessons = await fetchJSON(`/api/lessons?${params}`);
  renderBoard();
}

function groupKey(lesson) {
  return `${lesson.thu}|||${lesson.buoi}|||${lesson.tiet}`;
}

function uniqueSorted(values, rankFn) {
  return [...new Set(values)].sort((a, b) => {
    const ra = rankFn(a);
    const rb = rankFn(b);
    return ra === rb ? String(a).localeCompare(String(b), "vi") : ra - rb;
  });
}

function renderBoard() {
  const board = $("board");
  const lessons = state.lessons;
  if (!lessons.length) {
    $("legend").innerHTML = "";
    board.innerHTML = `<p class="empty">Không có tiết phù hợp bộ lọc. Hãy nhập Excel hoặc đổi bộ lọc.</p>`;
    return;
  }

  const days = uniqueSorted(lessons.map((l) => l.thu), dayRank);
  const slots = uniqueSorted(
    lessons.map((l) => `${l.buoi || "—"} · Tiết ${l.tiet}`),
    (label) => {
      const [buoi, tiet] = label.split(" · Tiết ");
      return (buoi === "Chiều" ? 50 : 0) + periodRank(tiet);
    }
  );

  const map = new Map();
  for (const lesson of lessons) {
    const key = `${lesson.thu}|||${lesson.buoi || "—"} · Tiết ${lesson.tiet}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(lesson);
  }

  const subjects = uniqueSorted(lessons.map((l) => l.mon_hoc), (v) => v.localeCompare(v, "vi"));
  $("legend").innerHTML = subjects
    .map((s) => `<span class="chip" style="border-color:${colorFor(s)};color:${colorFor(s)}">${escapeHtml(s)}</span>`)
    .join("");

  const thead = `<tr><th>Buổi / Tiết</th>${days.map((d) => `<th>${escapeHtml(d)}</th>`).join("")}</tr>`;
  const body = slots
    .map((slot) => {
      const cells = days
        .map((day) => {
          const items = map.get(`${day}|||${slot}`) || [];
          const seen = new Set();
          const unique = items.filter((item) => {
            const k = [item.mon_hoc, item.giao_vien, item.phong_hoc, item.lop, item.loai_tiet].join("|");
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          });
          return `<td>${unique.map(card).join("")}</td>`;
        })
        .join("");
      return `<tr><td>${escapeHtml(slot)}</td>${cells}</tr>`;
    })
    .join("");

  board.innerHTML = `<table class="grid"><thead>${thead}</thead><tbody>${body}</tbody></table>`;
}

function card(lesson) {
  const extra = {
    lop: `${lesson.giao_vien}${lesson.phong_hoc ? " · " + lesson.phong_hoc : ""}`,
    giao_vien: `${lesson.lop}${lesson.phong_hoc ? " · " + lesson.phong_hoc : ""}`,
    phong_hoc: `${lesson.lop} · ${lesson.giao_vien}`,
    ho_va_ten: `${lesson.giao_vien}${lesson.phong_hoc ? " · " + lesson.phong_hoc : ""}`,
  }[state.mode];

  const note = lesson.ghi_chu ? `<p>${escapeHtml(lesson.ghi_chu)}</p>` : "";
  const type = lesson.loai_tiet ? `<span class="tag">${escapeHtml(lesson.loai_tiet)}</span>` : "";
  return `<article class="lesson" style="--c:${colorFor(lesson.mon_hoc)}">
    <h3>${escapeHtml(lesson.mon_hoc || "(Trống)")}</h3>
    <p>${escapeHtml(extra)}</p>
    ${note}
    ${type}
  </article>`;
}

$("modes").addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  state.mode = btn.dataset.mode;
  for (const b of $("modes").querySelectorAll("button")) b.classList.toggle("active", b === btn);
  updateEntitySelect();
  loadLessons();
});

["entity", "buoi"].forEach((id) => $(id).addEventListener("change", loadLessons));
$("q").addEventListener("input", () => {
  clearTimeout($("q")._t);
  $("q")._t = setTimeout(loadLessons, 220);
});

$("file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const body = new FormData();
  body.append("file", file);
  try {
    const result = await fetchJSON("/api/import", { method: "POST", body });
    showFlash(result.message);
    await loadStats();
    await loadFilters();
    await loadLessons();
  } catch (err) {
    showFlash(err.message, true);
  }
});

$("print").addEventListener("click", () => window.print());

(async function init() {
  try {
    await loadStats();
    await loadFilters();
    await loadLessons();
  } catch (err) {
    showFlash(err.message, true);
  }
})();
