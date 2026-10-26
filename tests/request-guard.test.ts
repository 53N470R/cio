import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index";
import type { Env } from "../shared/types";
const context = {} as ExecutionContext;
const neverDB = {
  prepare() {
    throw Error("The guard must stop before SQL");
  },
};
test("API burst rejection happens before database access and returns a retry hint", async () => {
  const env = {
    DB: neverDB,
    AUTH_MODE: "public",
    ENVIRONMENT: "production",
    API_RATE_LIMITER: { limit: async () => ({ success: false }) },
  } as unknown as Env;
  for (const path of ["source-summary", "dashboard", "auth/session", "notes"]) {
    const response = await worker.fetch(
      new Request("https://cio.example/api/" + path),
      env,
      context,
    );
    assert.equal(response.status, 429);
    assert.equal(response.headers.get("retry-after"), "60");
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});
test("unknown and duplicate public query parameters cannot bypass the shared cache", async () => {
  const env = {
    DB: neverDB,
    AUTH_MODE: "public",
    ENVIRONMENT: "production",
  } as unknown as Env;
  for (const path of [
    "dashboard?nonce=1",
    "events?q=one&q=two",
    "source-summary?random=1",
    "market?currency=USD&nonce=1",
    "dashboard?compactSources=random",
    "sources?requested=random",
    "sources?limit=1000",
    "sources?ids=not%20valid",
  ]) {
    assert.equal(
      (
        await worker.fetch(
          new Request("https://cio.example/api/" + path),
          env,
          context,
        )
      ).status,
      400,
    );
  }
});
test("login flood guard stops requests without SQL or password hashing", async () => {
  const env = {
    DB: neverDB,
    AUTH_MODE: "public",
    ENVIRONMENT: "production",
    LOGIN_RATE_LIMITER: { limit: async () => ({ success: false }) },
  } as unknown as Env;
  const response = await worker.fetch(
    new Request("https://cio.example/api/auth/login", {
      method: "POST",
      headers: {
        Origin: "https://cio.example",
        "Content-Type": "application/json",
      },
      body: "{}",
    }),
    env,
    context,
  );
  assert.equal(response.status, 429);
});
test("production preflight requires all native abuse-protection bindings for public installs", async () => {
  const { productionConfigErrors } =
    await import("../scripts/production-config");
  const { readFileSync } = await import("node:fs");
  const { parse } = await import("jsonc-parser");
  const config = parse(
    readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"),
  );
  assert.deepEqual(
    productionConfigErrors(config, ["0007_private_notes.sql"]),
    [],
  );
  config.ratelimits = [];
  assert.equal(
    productionConfigErrors(config, ["0007_private_notes.sql"]).filter((e) =>
      e.includes("abuse-protection"),
    ).length,
    3,
  );
});
