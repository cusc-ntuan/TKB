const path = require('path');

function registerPageRoutes(app) {
  app.get('/upload', (_req, res) => {
    res.sendFile(path.join(__dirname, '..', '..', 'public', 'index.html'));
  });

  app.get('/settings', (_req, res) => {
    res.sendFile(path.join(__dirname, '..', '..', 'public', 'settings.html'));
  });
}

module.exports = { registerPageRoutes };
