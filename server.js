const path = require("path");
const express = require("express");
const multer = require("multer");
const { parseExcelBuffer } = require("./excel");
const { replaceAll, listLessons, filters, stats } = require("./db");
const { heartbeat } = require("./presence");
const {
  resolveTotalVisitors,
  fetchVercelAnalyticsDebug,
  getVercelAnalyticsConfigStatus,
} = require("./analytics");

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /\.(xlsx|xls|csv)$/i.test(file.originalname);
    cb(ok ? null : new Error("Chỉ nhận file Excel (.xlsx, .xls) hoặc CSV."), ok);
  },
});

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/upload", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/settings", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "settings.html"));
});

app.get("/api/stats", (_req, res) => {
  res.json(stats());
});

app.get("/api/filters", (_req, res) => {
  res.json(filters());
});

app.get("/api/lessons", (req, res) => {
  res.json(listLessons(req.query));
});

app.post("/api/presence", (req, res) => {
  try {
    const clientId = req.body?.clientId;
    res.json({ online: heartbeat(clientId) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/analytics", async (_req, res) => {
  const fallback = resolveTotalVisitors(process.env) ?? null;
  try {
    const debug = await fetchVercelAnalyticsDebug(process.env);
    if (debug.ok) {
      res.json({ totalVisitors: debug.totalVisitors, reason: debug.reason, status: debug.status });
      return;
    }

    res.json({
      totalVisitors: fallback,
      reason: debug.reason || getVercelAnalyticsConfigStatus(process.env),
      status: debug.status || (fallback !== null ? 'env-fallback' : 'missing-config'),
      httpStatus: debug.httpStatus,
    });
  } catch (_err) {
    res.json({
      totalVisitors: fallback,
      reason: getVercelAnalyticsConfigStatus(process.env),
      status: 'api-error',
      httpStatus: null,
    });
  }
});

app.post("/api/import", upload.single("file"), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Chưa chọn file Excel." });
    }    
    const rows = parseExcelBuffer(req.file.buffer);
    const result = replaceAll(rows);
    res.json({
      ...result,
      filename: req.file.originalname,
      message: `Đã nhập ${result.imported} dòng vào SQLite.`,
    });
  } catch (err) {
    res.status(400).json({ error: err.message || "Không đọc được file Excel." });
  }
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err.message || "Lỗi xử lý yêu cầu." });
});

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`Thời khóa biểu: http://localhost:${PORT}`);
    console.log(`Mạng nội bộ: http://${HOST}:${PORT}`);
  });
}

module.exports = app;
