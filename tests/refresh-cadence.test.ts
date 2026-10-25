import { test } from "node:test";
import assert from "node:assert/strict";
import { SOURCES } from "../worker/providers";
import {
  sweepSources,
  ingestionSignature,
  validIngestionSignature,
} from "../worker/sweep";
test("all publisher refresh intervals are at least twelve hours", () => {
  assert.ok(SOURCES.every((s) => s.intervalSeconds >= 43200));
});
test("a sweep advances successive batches without minute-by-minute delays", async () => {
  let calls = 0;
  await sweepSources({
    TURSO_AUTH_TOKEN: "test-token",
    SELF: {
      fetch: async () => Response.json({ checked: ++calls <= 20 ? 6 : 0 }),
    },
  } as any);
  assert.equal(calls, 21);
});
test("internal ingestion requires a valid fresh signature", async () => {
  const now = Date.now();
  const signature = await ingestionSignature("secret", String(now));
  assert.equal(
    await validIngestionSignature("secret", String(now), signature, now),
    true,
  );
  assert.equal(
    await validIngestionSignature("wrong", String(now), signature, now),
    false,
  );
  assert.equal(
    await validIngestionSignature(
      "secret",
      String(now),
      signature,
      now + 121000,
    ),
    false,
  );
});
test("a large catalogue never exceeds the platform worker-invocation limit in one tick", async () => {
  let calls = 0;
  await sweepSources({
    TURSO_AUTH_TOKEN: "test-token",
    SELF: {
      fetch: async () => {
        calls++;
        return Response.json({ checked: 6, skipped: false });
      },
    },
  } as any);
  assert.ok(calls <= 30);
});
