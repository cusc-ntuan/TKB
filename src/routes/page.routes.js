import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isAdminAuthenticated, renderAdminLoginPage } from '../lib/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function registerPageRoutes(app) {
  app.get('/help', (_req, res) => {
    return res.sendFile(path.join(__dirname, '..', '..', 'public', 'help.html'));
  });

  app.get('/import', (req, res) => {
    if (!isAdminAuthenticated(req)) {
      return res.type('html').send(renderAdminLoginPage('Vui lòng đăng nhập để truy cập chức năng nhập dữ liệu.'));
    }

    return res.sendFile(path.join(__dirname, '..', '..', 'public', 'import.html'));
  });

  app.get('/manage', (req, res) => {
    if (!isAdminAuthenticated(req)) {
      return res.type('html').send(renderAdminLoginPage('Vui lòng đăng nhập để quản lý thời khóa biểu.'));
    }
    return res.sendFile(path.join(__dirname, '..', '..', 'public', 'manage.html'));
  });

  app.get('/schedule-edit', (_req, res) => {
    return res.sendFile(path.join(__dirname, '..', '..', 'public', 'schedule-edit.html'));
  });

  app.get('/parents', (_req, res) => {
    return res.sendFile(path.join(__dirname, '..', '..', 'public', 'parents.html'));
  });
}

export { registerPageRoutes };
