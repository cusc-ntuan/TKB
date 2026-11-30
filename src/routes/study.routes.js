import { getAdminStudentDetails, getAdminStudentOverview } from "../lib/db.js";
import { requireAdmin } from "../lib/auth.js";

function registerStudyRoutes(app) {
  app.get("/api/manage/students", requireAdmin, async (_req, res) => {
    try {
      return res.json(await getAdminStudentOverview());
    } catch (error) {
      console.error("[database] Không thể tải thống kê học sinh", { error: error?.name || "Error" });
      return res.status(500).json({ error: "Không thể tải thống kê học sinh." });
    }
  });

  app.get("/api/manage/students/:studentId", requireAdmin, async (req, res) => {
    const studentId = Number(req.params.studentId);
    if (!Number.isSafeInteger(studentId) || studentId < 1) {
      return res.status(400).json({ error: "Mã học sinh không hợp lệ." });
    }
    try {
      const details = await getAdminStudentDetails(studentId);
      if (!details) return res.status(404).json({ error: "Không tìm thấy học sinh." });
      return res.json(details);
    } catch (error) {
      console.error("[database] Không thể tải chi tiết học sinh", { error: error?.name || "Error" });
      return res.status(500).json({ error: "Không thể tải chi tiết học sinh." });
    }
  });
}

export { registerStudyRoutes };
