import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createClient } from "@libsql/client";
import { TursoDatabase, databaseFor } from "../worker/database";
import { Store } from "../worker/store";
import { extractEvent } from "../worker/intelligence";
import { SOURCES } from "../worker/providers";
import type { Env } from "../shared/types";

async function database(t: any) {
  const client = createClient({ url: ":memory:" });
  t.after(() => client.close());
  for (const f of readdirSync(new URL("../migrations/", import.meta.url))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await client.executeMultiple(
      readFileSync(new URL("../migrations/" + f, import.meta.url), "utf8"),
    );
  return new TursoDatabase(client);
}
test("Turso adapter binds values safely, maps changes and first/all, and rolls back failed ordered batches", async (t) => {
  const db = await database(t);
  const value = "x'); DROP TABLE users; --";
  const insert = await db
    .prepare("INSERT INTO users(id,created_at) VALUES(?,?)")
    .bind(value, "now")
    .run();
  assert.equal(insert.meta.changes, 1);
  assert.equal(await db.prepare("SELECT id FROM users").first("id"), value);
  assert.deepEqual((await db.prepare("SELECT id FROM users").all()).results, [
    { id: value },
  ]);
  assert.equal(
    await db.prepare("SELECT id FROM users WHERE id='missing'").first(),
    null,
  );
  await assert.rejects(
    db.batch([
      db.prepare("INSERT INTO users VALUES('rollback','now')"),
      db.prepare("INSERT INTO users VALUES('rollback','now')"),
    ]),
  );
  assert.equal(
    await db
      .prepare("SELECT COUNT(*) n FROM users WHERE id='rollback'")
      .first("n"),
    0,
  );
});
test("existing CIO persistence, JSON classification, deduplication and lease semantics work on libSQL", async (t) => {
  const db = await database(t);
  const store = new Store(db);
  await store.initializeSources();
  await store.ensureUser("researcher");
  const a = {
    id: "real-test-article",
    clusterId: "real-test-event",
    sourceId: SOURCES[0].id,
    sourceName: SOURCES[0].name,
    url: "https://example.org/test",
    headline: "Mubadala commits USD 2 billion to AI infrastructure",
    summary: "Automated test fixture only.",
    publishedAt: "2026-10-25T01:00:00Z",
    fetchedAt: "2026-10-25T02:00:00Z",
  };
  await store.saveArticle(a, extractEvent(a));
  await store.saveArticle(a, extractEvent(a));
  assert.equal(
    (await store.statistics({ domain: "sovereign-wealth" })).eventCount,
    1,
  );
  assert.equal((await store.events("researcher", {})).total, 1);
  assert.equal(await store.acquireLease("one", "2026-10-25T02:00:00Z"), true);
  assert.equal(await store.acquireLease("two", "2026-10-25T02:00:01Z"), false);
  assert.equal(await store.renewLease("two", "2026-10-25T02:00:01Z"), false);
  await store.releaseLease("one");
  assert.equal(await store.acquireLease("two", "2026-10-25T02:00:01Z"), true);
});
test("provider selection fails closed instead of silently falling back or exposing credentials", () => {
  const d1 = {} as any;
  assert.equal(databaseFor({ DB: d1 } as Env), d1);
  assert.throws(
    () => databaseFor({ DB: d1, DATABASE_PROVIDER: "turso" } as Env),
    /configuration/i,
  );
  assert.throws(
    () => databaseFor({ DB: d1, DATABASE_PROVIDER: "unknown" } as Env),
    /provider/i,
  );
  assert.throws(
    () =>
      databaseFor({
        DB: d1,
        DATABASE_PROVIDER: "turso",
        TURSO_DATABASE_URL: "file:/tmp/secret",
        TURSO_AUTH_TOKEN: "secret-token-never-print",
      } as Env),
    (e) =>
      !String(e).includes("secret-token-never-print") &&
      /configuration/i.test(String(e)),
  );
});
test("fresh Turso initialization is idempotent and preserves existing rows", async (t) => {
  const { initializeTursoSchema } = await import("../scripts/turso-schema");
  const client = createClient({ url: ":memory:" });
  t.after(() => client.close());
  const sql = readdirSync(new URL("../migrations/", import.meta.url))
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) =>
      readFileSync(new URL("../migrations/" + f, import.meta.url), "utf8"),
    );
  await initializeTursoSchema(client, sql);
  await client.execute("INSERT INTO users VALUES('keep','now')");
  await initializeTursoSchema(client, sql);
  assert.equal(
    (await client.execute("SELECT COUNT(*) n FROM users")).rows[0].n,
    1,
  );
});

test("schema initialization permits only the reviewed obsolete-index replacement",async(t)=>{
 const {initializeTursoSchema}=await import('../scripts/turso-schema');
 const client=createClient({url:':memory:'});t.after(()=>client.close());
 await assert.rejects(initializeTursoSchema(client,['DROP TABLE users;']),/Unsupported schema migration/);
 await assert.rejects(initializeTursoSchema(client,['DROP INDEX unrelated_index;']),/Unsupported schema migration/);
});
