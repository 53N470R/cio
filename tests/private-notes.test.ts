import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index";
import { testDatabase } from "./helpers/sqlite";
import type { Env } from "../shared/types";
const context = {} as ExecutionContext;
const id = "11111111-1111-4111-8111-111111111111";
test("private notes require account authentication while news stays public", async () => {
  const env = {
    DB: testDatabase(),
    AUTH_MODE: "public",
    ENVIRONMENT: "production",
    ASSETS: { fetch: async () => new Response("public shell") },
  } as unknown as Env;
  const notes = await worker.fetch(
    new Request("https://cio.example/api/notes"),
    env,
    context,
  );
  assert.equal(notes.status, 401);
  assert.equal(notes.headers.has("www-authenticate"), false);
  const session = await worker.fetch(
    new Request("https://cio.example/api/auth/session"),
    env,
    context,
  );
  assert.equal(session.status, 200);
  assert.deepEqual(await session.json(), { user: null });
  assert.equal(
    (await worker.fetch(new Request("https://cio.example/"), env, context))
      .status,
    200,
  );
});
// Synthetic passwords only. Actual account secrets are never test fixtures.
async function fixture() {
  const { createPrivateWorkspace } =
    await import("../worker/private-workspace");
  const accounts = await Promise.all(
    ["jayesh", "jatin", "strr"].map(async (username, i) => {
      const salt = new Uint8Array(24).fill(i + 1);
      const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode("fixture-" + username),
        "PBKDF2",
        false,
        ["deriveBits"],
      );
      const bits = await crypto.subtle.deriveBits(
        { name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 },
        key,
        256,
      );
      return {
        username,
        iterations: 100000,
        salt: Buffer.from(salt).toString("hex"),
        hash: Buffer.from(bits).toString("hex"),
      };
    }),
  );
  const db = testDatabase(),
    env = { DB: db, AUTH_MODE: "public", ENVIRONMENT: "production" } as Env;
  const app = createPrivateWorkspace(accounts);
  const request = (
    path: string,
    options: {
      method?: string;
      body?: unknown;
      cookie?: string;
      origin?: string;
      url?: string;
    } = {},
  ) =>
    app.fetch(
      new Request((options.url ?? "https://cio.example/api/") + path, {
        method: options.method ?? "GET",
        headers: {
          ...(options.cookie ? { Cookie: options.cookie } : {}),
          ...(options.method
            ? {
                "Content-Type": "application/json",
                Origin: options.origin ?? "https://cio.example",
              }
            : {}),
          ...(options.origin ? { Origin: options.origin } : {}),
        },
        ...(options.body === undefined
          ? {}
          : { body: JSON.stringify(options.body) }),
      }),
      env,
      context,
    );
  const login = async (username: string) => {
    const r = await request("auth/login", {
      method: "POST",
      body: { username, password: "fixture-" + username },
    });
    assert.equal(r.status, 200);
    return r.headers.get("set-cookie")!.split(";")[0];
  };
  const save = (
    cookie: string,
    owner: string,
    content: string,
    version = 0,
    noteId = id,
  ) =>
    request("notes/" + noteId, {
      method: "PUT",
      cookie,
      body: { owner, title: "A private title", content, version },
    });
  return { db, request, login, save, accounts, app, env };
}
test("only fixed users login, persistent cookies are HttpOnly and signup is absent", async () => {
  const { request } = await fixture();
  const response = await request("auth/login", {
    method: "POST",
    body: { username: "JATIN", password: "fixture-jatin" },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { user: { username: "jatin" } });
  const cookie = response.headers.get("set-cookie")!;
  assert.match(cookie, /^__Host-cio_session=/);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.match(cookie, /Max-Age=34560000/);
  assert.ok(!cookie.includes("fixture"));
  for (const username of ["jatin", "intruder"])
    assert.equal(
      (
        await request("auth/login", {
          method: "POST",
          body: { username, password: "wrong" },
        })
      ).status,
      401,
    );
  assert.equal(
    (
      await request("auth/signup", {
        method: "POST",
        body: { username: "new", password: "fixture" },
      })
    ).status,
    404,
  );
  const session = await request("auth/session", {
    cookie: cookie.split(";")[0],
  });
  assert.deepEqual(await session.json(), { user: { username: "jatin" } });
  assert.match(session.headers.get("cache-control")!, /no-store/);
});
test("three users have isolated titled notebooks, including identical note IDs", async () => {
  const { request, login, save, db } = await fixture();
  const cookies: Record<string, string> = {};
  for (const username of ["jayesh", "jatin", "strr"]) {
    cookies[username] = await login(username);
    assert.equal(
      (await save(cookies[username], username, username + " private text"))
        .status,
      200,
    );
  }
  for (const username of ["jayesh", "jatin", "strr"]) {
    const response = await request("notes?owner=jayesh", {
      cookie: cookies[username],
    });
    const notebook = (await response.json()) as any;
    assert.equal(notebook.owner, username);
    assert.equal(notebook.items.length, 1);
    assert.equal(notebook.items[0].title, "A private title");
    assert.equal(notebook.items[0].content, undefined);
    const note = (await (
      await request("notes/" + id + "?owner=jayesh", {
        cookie: cookies[username],
      })
    ).json()) as any;
    assert.equal(note.owner, username);
    assert.equal(note.content, username + " private text");
    assert.equal(note.version, 1);
    assert.match(response.headers.get("cache-control")!, /no-store/);
  }
  assert.equal((await save(cookies.jatin, "jayesh", "leak", 1)).status, 403);
  assert.equal(
    (await request("notes", { cookie: "__Host-cio_session=" + "a".repeat(43) }))
      .status,
    401,
  );
  assert.equal((await request("notes")).status, 401);
  const rows = await db
    .prepare("SELECT token_hash FROM private_note_sessions")
    .all<{ token_hash: string }>();
  assert.equal(rows.results.length, 3);
  for (const row of rows.results)
    assert.match(row.token_hash, /^[a-f0-9]{64}$/);
  const other = crypto.randomUUID();
  assert.equal(
    (await save(cookies.jayesh, "jayesh", "second page", 0, other)).status,
    200,
  );
  assert.equal(
    (await request("notes/" + other, { cookie: cookies.jatin })).status,
    404,
  );
  assert.equal(
    (
      await request("notes/" + other, {
        method: "DELETE",
        cookie: cookies.jatin,
        body: { owner: "jatin", version: 1 },
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await request("notes/" + other, {
        method: "DELETE",
        cookie: cookies.jayesh,
        body: { owner: "jayesh", version: 1 },
      })
    ).status,
    200,
  );
});
test("logout revokes sessions, used cookies renew, drafts persist, and stale devices cannot overwrite", async () => {
  const { request, login, save, db } = await fixture();
  const cookie = await login("jayesh");
  await db.prepare("UPDATE private_note_sessions SET last_seen_at=0").run();
  assert.match(
    (await request("auth/session", { cookie })).headers.get("set-cookie")!,
    /Max-Age=34560000/,
  );
  assert.equal((await save(cookie, "jayesh", "saved first")).status, 200);
  assert.equal((await save(cookie, "jayesh", "stale overwrite")).status, 409);
  assert.equal(
    ((await (await request("notes/" + id, { cookie })).json()) as any).content,
    "saved first",
  );
  assert.equal(
    (
      await request("notes/" + id, {
        method: "DELETE",
        cookie,
        body: { owner: "jayesh", version: 0 },
      })
    ).status,
    409,
  );
  const logout = await request("auth/logout", {
    method: "POST",
    cookie,
    body: {},
  });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie")!, /Max-Age=0/);
  assert.equal((await request("notes", { cookie })).status, 401);
  const newCookie = await login("jayesh");
  assert.notEqual(newCookie, cookie);
  assert.equal(
    (
      (await (
        await request("notes/" + id, { cookie: newCookie })
      ).json()) as any
    ).content,
    "saved first",
  );
});
test("cross-origin writes and HTTP sessions fail, guessing is throttled and note size is bounded", async () => {
  const { request, login, save } = await fixture();
  assert.equal(
    (
      await request("auth/login", {
        method: "POST",
        origin: "https://attacker.example",
        body: { username: "strr", password: "fixture-strr" },
      })
    ).status,
    403,
  );
  const cookie = await login("strr");
  assert.equal(
    (
      await request("auth/logout", {
        method: "POST",
        cookie,
        origin: "https://other.example",
        body: {},
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("notes/" + id, {
        method: "PUT",
        cookie,
        origin: "https://other.example",
        body: { owner: "strr", title: "bad", content: "wrong", version: 0 },
      })
    ).status,
    403,
  );
  assert.equal((await save(cookie, "strr", "a".repeat(50001))).status, 400);
  assert.equal(
    (await request("notes", { cookie, url: "http://cio.example/api/" })).status,
    403,
  );
  for (let i = 0; i < 5; i++)
    await request("auth/login", {
      method: "POST",
      body: { username: "jatin", password: "wrong" },
    });
  const limited = await request("auth/login", {
    method: "POST",
    body: { username: "jatin", password: "wrong" },
  });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) > 0);
});
test("password rotation invalidates existing sessions and note writes remain read-only for other APIs", async () => {
  const { app, accounts, env, login, request } = await fixture();
  const cookie = await login("strr");
  const { createPrivateWorkspace } =
    await import("../worker/private-workspace");
  const rotated = createPrivateWorkspace(
    accounts.map((a) =>
      a.username === "strr" ? { ...a, hash: "a".repeat(64) } : a,
    ),
  );
  assert.equal(
    (
      await rotated.fetch(
        new Request("https://cio.example/api/notes", {
          headers: { Cookie: cookie },
        }),
        env,
        context,
      )
    ).status,
    401,
  );
  const r = await worker.fetch(
    new Request("https://cio.example/api/ingest", {
      method: "POST",
      headers: { Cookie: cookie, Origin: "https://cio.example" },
    }),
    env,
    context,
  );
  assert.equal(r.status, 403);
  assert.equal((await request("notes/not-an-id", { cookie })).status, 400);
});

test("the per-user notebook cap is atomic and existing notes remain editable at the cap", async () => {
  const { db, login, request, save } = await fixture();
  const cookie = await login("jatin");
  for (let i = 0; i < 100; i++)
    await db
      .prepare(
        "INSERT INTO private_notes(user_id,id,title,content,version,updated_at) VALUES(?,?,?,?,1,?)",
      )
      .bind(
        "jatin",
        i === 0 ? id : crypto.randomUUID(),
        "Page " + i,
        "saved",
        "2026-10-26T00:00:00Z",
      )
      .run();
  assert.equal(
    (await save(cookie, "jatin", "extra", 0, crypto.randomUUID())).status,
    409,
  );
  assert.equal((await save(cookie, "jatin", "edit at cap", 1)).status, 200);
  assert.equal(
    ((await (await request("notes", { cookie })).json()) as any).items.length,
    100,
  );
});
test("note write budgets reject updates and deletion without changing stored content", async () => {
  const { env, login, save, request } = await fixture();
  const cookie = await login("jayesh");
  await save(cookie, "jayesh", "keep this");
  env.NOTE_WRITE_LIMITER = { limit: async () => ({ success: false }) };
  assert.equal((await save(cookie, "jayesh", "over budget", 1)).status, 429);
  assert.equal(
    (
      await request("notes/" + id, {
        method: "DELETE",
        cookie,
        body: { owner: "jayesh", version: 1 },
      })
    ).status,
    429,
  );
  assert.equal(
    ((await (await request("notes/" + id, { cookie })).json()) as any).content,
    "keep this",
  );
});
test("existing Turso-style installations initialize only additive private tables on first login", async () => {
  const { db, login, save } = await fixture();
  for (const table of [
    "private_notes",
    "private_note_sessions",
    "private_login_limits",
  ])
    await db.prepare("DROP TABLE " + table).run();
  const cookie = await login("strr");
  assert.equal((await save(cookie, "strr", "new notebook")).status, 200);
});
test("private storage failures return a generic unavailable error with no SQL or secret details", async () => {
  const { app, env } = await fixture();
  const broken = {
    ...env,
    DB: {
      prepare() {
        throw Error("SQL SECRET token=do-not-expose");
      },
    },
  } as unknown as Env;
  const response = await app.fetch(
    new Request("https://cio.example/api/notes", {
      headers: { Cookie: "__Host-cio_session=" + "a".repeat(43) },
    }),
    broken,
    context,
  );
  assert.equal(response.status, 503);
  assert.ok(!(await response.text()).includes("do-not-expose"));
});

test('account-wide logout revokes all own sessions, preserves other owners and rejects CSRF', async()=>{
 const {request,login}=await fixture();
 const first=await login('jatin'),second=await login('jatin'),other=await login('jayesh');
 assert.equal((await request('auth/logout-all',{method:'POST',cookie:first,origin:'https://attacker.example',body:{}})).status,403);
 assert.equal((await request('auth/logout-all',{method:'POST',cookie:first,body:{}})).status,200);
 for(const cookie of [first,second])assert.equal((await request('notes',{cookie})).status,401);
 assert.equal((await request('notes',{cookie:other})).status,200);
 assert.equal((await request('auth/logout-all',{method:'POST',body:{}})).status,401);
});

test('all three account preferences save privately, reject wrong owners and cross-origin writes',async()=>{
 const {request,login}=await fixture();
 assert.equal((await request('account/preferences')).status,401);
 for(const [i,username] of ['jayesh','jatin','strr'].entries()) {
  const cookie=await login(username);
  assert.deepEqual(await (await request('account/preferences',{cookie})).json(),{});
  const preferences={theme:i===1?'light':'dark',mode:i===2?'terminal':'executive',timezone:'Asia/Kolkata'};
  assert.equal((await request('account/preferences',{method:'PUT',cookie,body:{...preferences,owner:username}})).status,200);
  const response=await request('account/preferences',{cookie});
  assert.match(response.headers.get('cache-control')!,/no-store/);
  assert.deepEqual(await response.json(),preferences);
  assert.equal((await request('account/preferences',{method:'PUT',cookie,body:{...preferences,owner:'other'}})).status,403);
  assert.equal((await request('account/preferences',{method:'PUT',cookie,origin:'https://evil.example',body:{...preferences,owner:username}})).status,403);
  assert.equal((await request('account/preferences',{method:'PUT',cookie,body:{...preferences,owner:username,timezone:'Invalid/Zone'}})).status,400);
 }
});
