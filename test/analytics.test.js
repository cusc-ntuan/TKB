const test = require('node:test');
const assert = require('node:assert/strict');

const { resolveTotalVisitors, extractVercelVisitorCount } = require('../analytics');

test('resolveTotalVisitors reads a numeric Vercel count from env', () => {
  assert.equal(resolveTotalVisitors({ VERCEL_ANALYTICS_TOTAL: '128' }), 128);
  assert.equal(resolveTotalVisitors({ VERCEL_TOTAL_VISITORS: ' 256 ' }), 256);
});

test('extractVercelVisitorCount reads the visitors value from a Vercel API payload', () => {
  assert.equal(extractVercelVisitorCount({ data: { visitors: 128 } }), 128);
  assert.equal(extractVercelVisitorCount({ data: [{ visitors: 256 }] }), 256);
  assert.equal(extractVercelVisitorCount({ data: { total: 999 } }), 999);
});

test('resolveTotalVisitors returns null when no Vercel count is configured', () => {
  assert.equal(resolveTotalVisitors({}), null);
});
