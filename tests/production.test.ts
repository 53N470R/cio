import { test } from "node:test";
import assert from "node:assert/strict";
import { productionConfigErrors } from "../scripts/production-config";
import { authenticate } from "../worker/auth";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import type { Env } from "../shared/types";
const good = () => ({
  vars: {
    ENVIRONMENT: "production",
    ACCESS_TEAM_DOMAIN: "atlas-test.cloudflareaccess.com",
    ACCESS_AUD: "a".repeat(64),
  },
  assets: { run_worker_first: true },
  triggers: { crons: ["* * * * *"] },
  d1_databases: [
    {
      binding: "DB",
      database_name: "atlas",
      database_id: "11111111-2222-4333-8444-555555555555",
      migrations_dir: "migrations",
    },
  ],
});
test("production preflight rejects placeholder database, missing Access, local bypass and unprotected assets", () => {
  const c: any = good();
  c.d1_databases[0].database_id = "00000000-0000-0000-0000-000000000000";
  c.vars.ACCESS_AUD = "";
  c.vars.AUTH_MODE = "local";
  c.assets.run_worker_first = false;
  assert.ok(productionConfigErrors(c, ["0001_atlas.sql"]).length >= 4);
  assert.deepEqual(productionConfigErrors(good(), ["0001_atlas.sql"]), []);
  assert.ok(
    productionConfigErrors({ ...good(), triggers: { crons: [] } }, []).length >=
      2,
  );
});
test("Access accepts a signed identity and rejects wrong audience, expiry and missing expiration", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  jwk.kid = "atlas-test";
  const env = {
    ENVIRONMENT: "production",
    ACCESS_TEAM_DOMAIN: "atlas-test.cloudflareaccess.com",
    ACCESS_AUD: "a".repeat(64),
  } as Env;
  const jwks = async () =>
    new Response(JSON.stringify({ keys: [jwk] }), {
      headers: { "content-type": "application/json" },
    });
  const token = async (
    aud = env.ACCESS_AUD!,
    expires: string | null = "1h",
  ) => {
    let jwt = new SignJWT({})
      .setProtectedHeader({ alg: "RS256", kid: "atlas-test" })
      .setIssuer("https://atlas-test.cloudflareaccess.com")
      .setSubject("test-researcher")
      .setAudience(aud)
      .setIssuedAt();
    if (expires) jwt = jwt.setExpirationTime(expires);
    return jwt.sign(privateKey);
  };
  const req = (jwt: string) =>
    new Request("https://atlas.example.com/api/dashboard", {
      headers: { "Cf-Access-Jwt-Assertion": jwt },
    });
  assert.ok(await authenticate(req(await token()), env, jwks));
  assert.equal(await authenticate(req(await token("wrong")), env, jwks), null);
  assert.equal(
    await authenticate(req(await token(env.ACCESS_AUD, "-1h")), env, jwks),
    null,
  );
  assert.equal(
    await authenticate(req(await token(env.ACCESS_AUD, null)), env, jwks),
    null,
  );
});

test("0002 upgrades an existing schema without losing personal state or history", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { readFileSync } = await import("node:fs");
  const db = new DatabaseSync(":memory:");
  db.exec(
    readFileSync(
      new URL("../migrations/0001_atlas.sql", import.meta.url),
      "utf8",
    ),
  );
  db.exec(
    "INSERT INTO users VALUES('alice','2026-10-16'); INSERT INTO preferences VALUES('alice','{\"theme\":\"light\"}','2026-10-16'); INSERT INTO watchlists VALUES('watch','alice','Mubadala','investor','2026-10-16'); INSERT INTO ingestion_runs(id,started_at) VALUES('old-run','2026-10-15');",
  );
  db.exec(
    readFileSync(
      new URL("../migrations/0002_intelligence_readiness.sql", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM watchlists").get()!.n, 1);
  assert.equal(
    db.prepare("SELECT record FROM preferences").get()!.record,
    '{"theme":"light"}',
  );
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM ingestion_runs").get()!.n,
    1,
  );
  db.close();
});

test("scheduled handler persists a completed run and bounds extreme publisher retry delays", async () => {
  const { testDatabase } = await import("./helpers/sqlite");
  const { default: worker } = await import("../worker/index");
  const db = testDatabase();
  const original = globalThis.fetch;
  const pending: Promise<unknown>[] = [];
  globalThis.fetch = async () =>
    new Response("limited", {
      status: 429,
      headers: { "retry-after": "1e300" },
    });
  try {
    worker.scheduled(
      {} as ScheduledController,
      { DB: db, ENVIRONMENT: "production" } as Env,
      {
        waitUntil(p: Promise<unknown>) {
          pending.push(p);
        },
      } as ExecutionContext,
    );
    await Promise.all(pending);
    const run = await db.prepare("SELECT * FROM ingestion_runs").first<any>();
    assert.ok(run.completed_at);
    assert.equal(run.failures, 2);
    const states = await db
      .prepare("SELECT next_fetch,last_attempt FROM sources WHERE failures>0")
      .all<any>();
    for (const s of states.results)
      assert.equal(
        Date.parse(s.next_fetch) - Date.parse(s.last_attempt),
        7 * 864e5,
      );
  } finally {
    globalThis.fetch = original;
  }
});

test("a failed provider database read retains the ingestion lease until its sibling settles", async () => {
  const { testDatabase } = await import("./helpers/sqlite");
  const { Store } = await import("../worker/store");
  const { ingest } = await import("../worker/ingestion");
  const { SOURCES } = await import("../worker/providers");
  const db = testDatabase();
  const store = new Store(db);
  let startFetch!: () => void, finishFetch!: () => void;
  const started = new Promise<void>((resolve) => {
    startFetch = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    finishFetch = resolve;
  });
  const faulty = {
    ...db,
    prepare(sql: string) {
      if (sql === "SELECT * FROM sources WHERE id=?")
        return {
          bind(id: string) {
            if (id === SOURCES[0].id)
              return {
                async first() {
                  throw new Error("transient database failure");
                },
              };
            return db.prepare(sql).bind(id);
          },
        };
      return db.prepare(sql);
    },
  } as D1Database;
  let settled = false;
  const running = ingest(
    { DB: faulty } as Env,
    async () => {
      startFetch();
      await gate;
      return new Response("<rss><channel/></rss>");
    },
    "2026-10-16T02:00:00.000Z",
  )
    .then(
      () => null,
      (error) => error,
    )
    .then((result) => {
      settled = true;
      return result;
    });
  try {
    await started;
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(
      settled,
      false,
      "the failing sibling must not end the run early",
    );
    assert.equal(
      await store.acquireLease("contender", "2026-10-16T02:00:01.000Z"),
      false,
    );
  } finally {
    finishFetch();
    await running;
  }
  assert.match((await running).message, /transient database failure/);
  assert.equal(
    await store.acquireLease("contender", "2026-10-16T02:00:01.000Z"),
    true,
  );
});
