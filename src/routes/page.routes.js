const path = require('path');

function registerPageRoutes(app) {
  app.get('/upload', (_req, res) => {
    res.sendFile(path.join(__dirname, '..', '..', 'public', 'index.html'));
  });
}

module.exports = { registerPageRoutes };
