import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index";
import { testDatabase } from "./helpers/sqlite";
import { productionConfigErrors } from "../scripts/production-config";
import type { Env } from "../shared/types";
test("public mode serves the website and research without authentication or creating a user", async () => {
  const db = testDatabase();
  const env = {
    DB: db,
    ENVIRONMENT: "production",
    AUTH_MODE: "public",
    ASSETS: { fetch: async () => new Response("shell") },
  } as unknown as Env;
  for (const path of [
    "/",
    "/api/dashboard",
    "/api/events",
    "/api/preferences",
    "/api/watchlists",
    "/api/notifications/counts",
  ]) {
    const r = await worker.fetch(
      new Request(`https://cio.example.com${path}`),
      env,
      {} as ExecutionContext,
    );
    assert.equal(r.status, 200, path);
    assert.equal(r.headers.has("www-authenticate"), false);
  }
  assert.equal(
    await db.prepare("SELECT COUNT(*) AS n FROM users").first("n"),
    0,
  );
});
test("public mode refuses all mutations and operational health without a login prompt", async () => {
  const env = {
    DB: testDatabase(),
    ENVIRONMENT: "production",
    AUTH_MODE: "public",
  } as Env;
  for (const [path, method] of [
    ["/api/ingest", "POST"],
    ["/api/preferences", "PUT"],
    ["/api/health", "GET"],
    ["/api/events/a/review", "POST"],
  ]) {
    const r = await worker.fetch(
      new Request(`https://cio.example.com${path}`, { method }),
      env,
      {} as ExecutionContext,
    );
    assert.equal(r.status, 403);
    assert.equal(r.headers.has("www-authenticate"), false);
  }
});
test("explicit public production mode passes configuration checks without Access or password secrets", () => {
  assert.deepEqual(
    productionConfigErrors(
      {
        vars: { ENVIRONMENT: "production", AUTH_MODE: "public" },
        ratelimits: [
          "API_RATE_LIMITER",
          "LOGIN_RATE_LIMITER",
          "NOTE_WRITE_LIMITER",
        ].map((name, i) => ({
          name,
          namespace_id: String(710269001 + i),
          simple: { limit: 60, period: 60 },
        })),
        assets: { run_worker_first: true },
        triggers: { crons: ["* * * * *"] },
        d1_databases: [
          {
            binding: "DB",
            database_id: "8f3be44a-0237-46fd-991d-323fb244d215",
            migrations_dir: "migrations",
          },
        ],
      },
      ["0001_atlas.sql"],
    ),
    [],
  );
});
