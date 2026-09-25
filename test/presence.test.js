const assert = require("node:assert/strict");
const test = require("node:test");
const { heartbeat } = require("../src/lib/presence");

test("counts unique active clients", () => {
  const clientId = `test-${Date.now()}-${Math.random()}`;

  assert.equal(heartbeat(clientId), 1);
  assert.equal(heartbeat(clientId), 1);
});

test("rejects a missing client id", () => {
  assert.throws(() => heartbeat(), /Thiếu mã phiên trực tuyến/);
});
