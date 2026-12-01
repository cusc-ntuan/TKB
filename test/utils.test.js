import assert from "node:assert/strict";
import test from "node:test";
import resolveDefaultDayDefault, { requestJSON, resolveDefaultDay } from "../public/js/utils.js";

test("resolveDefaultDay is available via both default and named imports", () => {
  assert.equal(resolveDefaultDayDefault, resolveDefaultDay);
});

test("resolveDefaultDay keeps Sunday as a valid timetable day", () => {
  const sunday = new Date("2026-09-27T12:00:00");
  assert.equal(resolveDefaultDay(sunday), "CN");
});

test("resolveDefaultDay advances past 18:00 to the next day", () => {
  const evening = new Date("2026-09-25T19:00:00");
  assert.equal(resolveDefaultDay(evening), "Thứ 7");
});

test("requestJSON defaults to no-store and JSON content type for JSON bodies", async () => {
  const originalFetch = globalThis.fetch;
  let requestOptions;
  globalThis.fetch = async (_url, options) => {
    requestOptions = options;
    return new Response('{"ok":true}', { status: 200 });
  };

  try {
    assert.deepEqual(await requestJSON("/api/example", {
      method: "POST",
      body: JSON.stringify({ value: 1 }),
    }), { ok: true });
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(requestOptions.cache, "no-store");
  assert.equal(requestOptions.headers["Content-Type"], "application/json");
});

test("requestJSON lets the browser set the multipart content type", async () => {
  const originalFetch = globalThis.fetch;
  let requestOptions;
  globalThis.fetch = async (_url, options) => {
    requestOptions = options;
    return new Response('{"ok":true}', { status: 200 });
  };
  const body = new FormData();
  body.append("file", new Blob(["data"]), "sample.csv");

  try {
    await requestJSON("/api/import", { method: "POST", body });
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(requestOptions.headers["Content-Type"], undefined);
});

test("requestJSON surfaces non-JSON server errors", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("Unavailable", { status: 503 });

  try {
    await assert.rejects(requestJSON("/api/example"), /Lỗi máy chủ \(503\)/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
