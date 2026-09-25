const VISITOR_ENV_KEYS = [
  'VERCEL_ANALYTICS_TOTAL',
  'VERCEL_TOTAL_VISITORS',
  'VERCEL_VISITOR_COUNT',
  'VERCEL_VIEWERS_TOTAL',
];

function parseVisitorCount(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const value = Number.parseInt(String(raw).replace(/[^\d-]/g, ''), 10);
  return Number.isNaN(value) ? null : value;
}

function resolveTotalVisitors(env = process.env) {
  for (const key of VISITOR_ENV_KEYS) {
    const raw = env[key];
    const value = parseVisitorCount(raw);
    if (value !== null) return value;
  }
  return null;
}

function extractVercelVisitorCount(payload) {
  const data = payload?.data;
  if (data && typeof data === 'object') {
    const direct = parseVisitorCount(data.visitors ?? data.total ?? data.count ?? data.value);
    if (direct !== null) return direct;
  }
  if (Array.isArray(data) && data.length) {
    const first = data[0];
    const fallback = parseVisitorCount(first.visitors ?? first.total ?? first.count ?? first.value);
    if (fallback !== null) return fallback;
  }
  return null;
}

function getVercelProjectId(env = process.env) {
  return env.VERCEL_PROJECT_ID || env.VERCEL_ANALYTICS_PROJECT_ID || env.PROJECT_ID || null;
}

function getVercelToken(env = process.env) {
  return env.VERCEL_TOKEN || env.VERCEL_ACCESS_TOKEN || env.VERCEL_ANALYTICS_TOKEN || null;
}

function getVercelTeamId(env = process.env) {
  return env.VERCEL_TEAM_ID || env.VERCEL_ANALYTICS_TEAM_ID || env.TEAM_ID || null;
}

function getVercelAnalyticsConfigStatus(env = process.env) {
  const token = getVercelToken(env);
  const projectId = getVercelProjectId(env);
  const teamId = getVercelTeamId(env);

  if (!token || !projectId) {
    return 'Thiếu VERCEL_TOKEN hoặc VERCEL_PROJECT_ID';
  }

  if (!teamId && env.VERCEL_TEAM_ID === undefined && env.VERCEL_ANALYTICS_TEAM_ID === undefined) {
    return 'Sẵn sàng: projectId và token đã có, teamId là tùy chọn cho project thuộc team';
  }

  return 'Cấu hình Vercel Analytics đã có đủ thông tin';
}

async function fetchVercelAnalyticsTotal(env = process.env) {
  const token = getVercelToken(env);
  const projectId = getVercelProjectId(env);
  if (!token || !projectId) return null;

  const url = new URL('https://api.vercel.com/v1/query/web-analytics/visits/count');
  url.searchParams.set('projectId', projectId);
  const teamId = getVercelTeamId(env);
  if (teamId) url.searchParams.set('teamId', teamId);
  url.searchParams.set('since', '1970-01-01');
  url.searchParams.set('until', '2100-12-31');

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) return null;

  const payload = await response.json();
  return extractVercelVisitorCount(payload);
}

module.exports = {
  resolveTotalVisitors,
  VISITOR_ENV_KEYS,
  extractVercelVisitorCount,
  fetchVercelAnalyticsTotal,
  getVercelProjectId,
  getVercelToken,
  getVercelTeamId,
  getVercelAnalyticsConfigStatus,
};
