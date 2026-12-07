import { buildAfternoonCalendar } from '../lib/calendar-export.js';
import { getParentUserId } from '../lib/auth.js';
import { listParentStudents, listLessons, filters, stats, dataStatus } from '../lib/db.js';

function registerLessonRoutes(app) {
  app.get('/api/stats', async (_req, res) => {
    res.json(await stats());
  });

  app.get('/api/data-status', async (_req, res) => {
    res.json(await dataStatus());
  });

  app.get('/api/filters', async (_req, res) => {
    res.json(await filters());
  });

  app.get('/api/lessons', async (req, res) => {
    res.json(await listLessons(req.query));
  });

  app.get('/api/calendar/afternoon.ics', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const mode = typeof req.query.mode === 'string' ? req.query.mode : '';
    const entity = typeof req.query[mode] === 'string' ? req.query[mode].trim() : '';
    const parentUserId = getParentUserId(req);
    if (!parentUserId) {
      return res.status(401).type('text/plain').send('Vui lòng đăng nhập tài khoản phụ huynh trước khi tạo lịch.');
    }
    if (mode !== 'ho_va_ten' || !entity) {
      return res.status(400).type('text/plain').send('Vui lòng chọn học sinh đã đăng ký trước khi tạo lịch.');
    }

    try {
      const filters = { [mode]: entity, buoi: 'Chiều' };
      const lessons = await listLessons(filters);
      const students = await listParentStudents(parentUserId);
      const registeredStudent = students.find((student) => student.ho_va_ten === entity);
      if (!registeredStudent) {
        return res.status(403).type('text/plain').send('Tên học sinh không thuộc tài khoản đã đăng nhập.');
      }
      const parentLessons = registeredStudent.lessons
        .filter((lesson) => lesson.buoi === 'Chiều')
        .map((lesson) => ({
          ...lesson,
          student_id: registeredStudent.id,
          ho_va_ten: registeredStudent.ho_va_ten,
          lop: registeredStudent.lop,
        }));
      lessons.push(...parentLessons);

      const status = await dataStatus();
      const calendar = buildAfternoonCalendar(lessons, {
        effectiveDate: status.effectiveDate,
        now: new Date(),
        timeZone: 'Asia/Ho_Chi_Minh',
        entityLabel: entity,
      });
      if (!calendar) {
        return res.status(404).type('text/plain')
          .send('Không còn tiết học buổi chiều trong tuần này để thêm vào lịch.');
      }

      return res
        .set('Content-Type', 'text/calendar; charset=utf-8')
        .set('Content-Disposition', 'inline; filename="thoi-khoa-bieu-buoi-chieu.ics"')
        .send(calendar);
    } catch (error) {
      console.error('[calendar] Không thể tạo tệp lịch', { error: error?.name || 'Error' });
      return res.status(500).type('text/plain').send('Không thể tạo tệp lịch.');
    }
  });
}

export { registerLessonRoutes };
