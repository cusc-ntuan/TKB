const { listLessons, filters, stats } = require('../lib/db');

function registerLessonRoutes(app) {
  app.get('/api/stats', (_req, res) => {
    res.json(stats());
  });

  app.get('/api/filters', (_req, res) => {
    res.json(filters());
  });

  app.get('/api/lessons', (req, res) => {
    res.json(listLessons(req.query));
  });
}

module.exports = { registerLessonRoutes };
