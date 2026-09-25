const {
  resolveTotalVisitors,
  fetchVercelAnalyticsDebug,
  getVercelAnalyticsConfigStatus,
} = require('../services/analytics.service');

function registerAnalyticsRoutes(app) {
  app.get('/api/analytics', async (_req, res) => {
    const fallback = resolveTotalVisitors(process.env) ?? null;

    try {
      const debug = await fetchVercelAnalyticsDebug(process.env);
      if (debug.ok) {
        res.json({
          todayVisitors: debug.todayVisitors,
          todayTime: debug.todayTime,
          totalVisitors: debug.totalVisitors,
          totalTime: debug.totalTime,
          reason: debug.reason,
          status: debug.status,
        });
        return;
      }

      res.json({
        todayVisitors: debug.todayVisitors ?? null,
        totalVisitors: debug.totalVisitors ?? fallback,
        reason: debug.reason || getVercelAnalyticsConfigStatus(process.env),
        status: debug.status || (fallback !== null ? 'env-fallback' : 'missing-config'),
        httpStatus: debug.httpStatus,
      });
    } catch (_err) {
      res.json({
        todayVisitors: null,
        totalVisitors: fallback,
        reason: getVercelAnalyticsConfigStatus(process.env),
        status: 'api-error',
        httpStatus: null,
      });
    }
  });
}

module.exports = { registerAnalyticsRoutes };
