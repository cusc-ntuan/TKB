import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

const previousUsername = process.env.ADMIN_USERNAME;
const previousPassword = process.env.ADMIN_PASSWORD;
const previousSecret = process.env.ADMIN_SESSION_SECRET;

process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD = 'secret-password';
process.env.ADMIN_SESSION_SECRET = 'unit-test-secret-with-at-least-32-bytes';

const {
  createAdminSessionToken,
  isAdminConfigured,
  isSessionSecretConfigured,
  renderAdminLoginPage,
  verifyAdminSessionToken,
} = await import('../src/lib/auth.js');

test('admin session token validates the expected username', () => {
  assert.equal(isAdminConfigured(), true);
  const token = createAdminSessionToken('admin');
  assert.equal(verifyAdminSessionToken(token), 'admin');
  assert.equal(verifyAdminSessionToken('invalid.token'), null);
});

test('admin login page uses shared styles and exposes accessible navigation', () => {
  const html = renderAdminLoginPage('Vui lòng đăng nhập.');

  assert.match(html, /href="\/styles\/main\.css"/);
  assert.match(html, /class="skip-link" href="#main-content"/);
  assert.match(html, /<main id="main-content" class="admin-login-card"/);
  assert.match(html, /href="\/">Về trang thời khóa biểu<\/a>/);
});

test('admin session signing and verification are disabled without a strong configured secret', () => {
  const secret = process.env.ADMIN_SESSION_SECRET;
  const token = createAdminSessionToken('admin');
  const legacyPayload = Buffer.from(JSON.stringify({
    username: 'admin',
    exp: Date.now() + 60_000,
  })).toString('base64url');
  const legacySignature = crypto.createHmac('sha256', 'tkb-local-admin-secret-change-me')
    .update(legacyPayload)
    .digest('hex');
  try {
    delete process.env.ADMIN_SESSION_SECRET;
    assert.equal(isSessionSecretConfigured(), false);
    assert.equal(isAdminConfigured(), false);
    assert.equal(verifyAdminSessionToken(token), null);
    assert.equal(verifyAdminSessionToken(`${legacyPayload}.${legacySignature}`), null);
    assert.throws(() => createAdminSessionToken('admin'), /ADMIN_SESSION_SECRET/);

    process.env.ADMIN_SESSION_SECRET = 'too-short';
    assert.equal(isSessionSecretConfigured(), false);
    assert.equal(verifyAdminSessionToken(token), null);
  } finally {
    process.env.ADMIN_SESSION_SECRET = secret;
  }
});

test.after(() => {
  if (previousUsername === undefined) delete process.env.ADMIN_USERNAME;
  else process.env.ADMIN_USERNAME = previousUsername;

  if (previousPassword === undefined) delete process.env.ADMIN_PASSWORD;
  else process.env.ADMIN_PASSWORD = previousPassword;

  if (previousSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
  else process.env.ADMIN_SESSION_SECRET = previousSecret;
});
