const path = require("path");
const express = require("express");
const { config } = require("./config");
const { registerAnalyticsRoutes } = require("./routes/analytics.routes");
const { registerImportRoutes } = require("./routes/import.routes");
const { registerLessonRoutes } = require("./routes/lessons.routes");
const { registerPageRoutes } = require("./routes/page.routes");
const { registerPresenceRoutes } = require("./routes/presence.routes");

const app = express();
const PORT = config.port;
const HOST = config.host;

app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

registerPageRoutes(app);
registerLessonRoutes(app);
registerPresenceRoutes(app);
registerAnalyticsRoutes(app);
registerImportRoutes(app);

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
