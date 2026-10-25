import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchBounded, readBounded } from "../worker/providers";
test("edge fetch uses supported manual redirects and refuses unreviewed redirect destinations", async () => {
  await assert.rejects(
    () =>
      fetchBounded("https://example.org/feed", {}, async (_url, init) => {
        if (init?.redirect === "error")
          throw new Error("Unsupported redirect mode");
        return new Response(null, {
          status: 302,
          headers: { location: "http://127.0.0.1/private" },
        });
      }),
    /redirect/i,
  );
  const response = await fetchBounded(
    "https://example.org/feed",
    {},
    async (_url, init) => {
      if (init?.redirect === "error")
        throw new Error("Unsupported redirect mode");
      return new Response("feed");
    },
  );
  assert.equal(await response.text(), "feed");
});
test("temporary provider failures retry within bounds and oversized bodies are rejected", async () => {
  let count = 0;
  const response = await fetchBounded(
    "https://example.org/feed",
    {},
    async () =>
      new Response(++count === 2 ? "feed" : "error", {
        status: count === 2 ? 200 : 503,
      }),
  );
  assert.equal(await response.text(), "feed");
  assert.equal(count, 2);
  await assert.rejects(
    () => readBounded(new Response("12345"), 4),
    /size limit/,
  );
});
test("explicit Retry-After prevents immediate retries and is preserved for the scheduler", async () => {
  let calls = 0;
  const r = await fetchBounded("https://example.org/feed", {}, async () => {
    calls++;
    return new Response(null, {
      status: 429,
      headers: { "Retry-After": "3600" },
    });
  });
  assert.equal(r.status, 429);
  assert.equal(calls, 1);
});
