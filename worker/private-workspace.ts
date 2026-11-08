import { Hono, type Context } from "hono";
import type { Env } from "../shared/types";
import type { Database } from "../shared/database";
import { allowRequest } from "./request-guard";
import { databaseFor } from "./database";

export interface NoteAccount {
  username: string;
  iterations: number;
  salt: string;
  hash: string;
}
type Bindings = { Bindings: Env };
type Note = {
  id: string;
  title: string;
  content: string;
  version: number;
  updated_at: string;
};
type Session = {
  user_id: string;
  credential_version: string;
  last_seen_at: number;
  token_hash: string;
};
const MAX_AGE = 400 * 24 * 60 * 60;
const encoder = new TextEncoder();
const schema = [
  `CREATE TABLE IF NOT EXISTS private_note_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL CHECK(user_id IN ('jayesh','jatin','strr')),credential_version TEXT NOT NULL,created_at INTEGER NOT NULL,last_seen_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS private_notes(user_id TEXT NOT NULL CHECK(user_id IN ('jayesh','jatin','strr')),id TEXT NOT NULL,title TEXT NOT NULL,content TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),updated_at TEXT NOT NULL,PRIMARY KEY(user_id,id))`,
  `CREATE TABLE IF NOT EXISTS private_login_limits(key TEXT PRIMARY KEY,window INTEGER NOT NULL,count INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS private_login_window ON private_login_limits(window)`,
];
const hex = (data: ArrayBuffer) =>
  Array.from(new Uint8Array(data), (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
const bytes = (s: string) =>
  Uint8Array.from(s.match(/../g)!, (v) => parseInt(v, 16));
const digest = async (s: string) =>
  hex(await crypto.subtle.digest("SHA-256", encoder.encode(s)));
class RequestError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 409 | 429,
    message: string,
  ) {
    super(message);
  }
}
// Additive, idempotent bootstrap for the existing Turso install; D1 uses migration 0007.
async function withSchema<T>(
  db: Database,
  action: () => Promise<T>,
): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (
      !/no such table:?\s*(?:main\.)?private_(?:notes|note_sessions|login_limits)/i.test(
        String(error),
      )
    )
      throw error;
    await db.batch(schema.map((sql) => db.prepare(sql)));
    return action();
  }
}
function cookieName(c: Context<Bindings>) {
  return new URL(c.req.url).protocol === "https:"
    ? "__Host-cio_session"
    : "cio_session_dev";
}
function token(c: Context<Bindings>): string | null {
  const name = cookieName(c);
  const values = (c.req.header("Cookie") ?? "")
    .split(";")
    .map((x) => x.trim())
    .filter((x) => x.startsWith(name + "="));
  if (values.length !== 1) return null;
  const value = values[0].slice(name.length + 1);
  return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}
function setCookie(c: Context<Bindings>, value: string, age = MAX_AGE) {
  c.header(
    "Set-Cookie",
    `${cookieName(c)}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(c.req.url).protocol === "https:" ? "; Secure" : ""}`,
  );
}
async function body(
  c: Context<Bindings>,
  max = 256000,
): Promise<Record<string, unknown>> {
  if (!/^application\/json(?:\s*;|$)/i.test(c.req.header("Content-Type") ?? ""))
    throw new RequestError(400, "Send a JSON request.");
  const reader = c.req.raw.body?.getReader();
  if (!reader) throw new RequestError(400, "Invalid request.");
  let size = 0,
    text = "";
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new RequestError(400, "Request is too large.");
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const data = JSON.parse(text + decoder.decode());
    if (!data || typeof data !== "object" || Array.isArray(data)) throw Error();
    return data;
  } catch {
    throw new RequestError(400, "Invalid request.");
  }
}
function noteId(c: Context<Bindings>) {
  const id = c.req.param("id") ?? "";
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)
  )
    throw new RequestError(400, "Invalid note.");
  return id;
}
function expected(body: Record<string, unknown>, session: Session) {
  if (body.owner !== session.user_id)
    throw new RequestError(
      403,
      "The signed-in account changed. Reload before saving.",
    );
  if (!Number.isSafeInteger(body.version) || (body.version as number) < 0)
    throw new RequestError(400, "Invalid note version.");
  return body.version as number;
}
function serialize(row: Note, user: string) {
  return {
    owner: user,
    id: row.id,
    title: row.title,
    content: row.content,
    version: row.version,
    updatedAt: row.updated_at,
  };
}
export function createPrivateWorkspace(definitions: readonly NoteAccount[]) {
  const accounts = new Map(definitions.map((a) => [a.username, a]));
  if (
    accounts.size !== 3 ||
    !["jayesh", "jatin", "strr"].every((name) => accounts.has(name)) ||
    definitions.some(
      (a) =>
        a.iterations !== 100000 ||
        !/^[a-f0-9]{48}$/.test(a.salt) ||
        !/^[a-f0-9]{64}$/.test(a.hash),
    )
  )
    throw new Error("Invalid fixed-account configuration");
  const app = new Hono<Bindings>();
  const routes = ["/api/auth/*", "/api/notes", "/api/notes/*", "/api/account/preferences", "/api/account/translation-status"];
  for (const route of routes)
    app.use(route, async (c, next) => {
      c.header("Cache-Control", "private, no-store");
      c.header("Vary", "Cookie");
      const url = new URL(c.req.url);
      const local =
        c.env.ENVIRONMENT === "development" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if (url.protocol !== "https:" && !local)
        return c.json({ error: "A secure connection is required." }, 403);
      if (!["GET", "HEAD"].includes(c.req.method)) {
        const origin = c.req.header("Origin");
        const devOrigin =
          local &&
          /^http:\/\/(127\.0\.0\.1|localhost):5173$/.test(origin ?? "");
        if (
          (origin !== url.origin && !devOrigin) ||
          c.req.header("Sec-Fetch-Site") === "cross-site"
        )
          return c.json({ error: "Cross-origin write rejected." }, 403);
      }
      await next();
    });
  app.onError((error, c) => {
    if (error instanceof RequestError)
      return c.json({ error: error.message }, error.status);
    // Do not log SQL, cookies, credentials, or note text on a storage failure.
    return c.json(
      { error: "Private notes are temporarily unavailable. Please try again." },
      503,
    );
  });
  async function session(
    c: Context<Bindings>,
    required = true,
  ): Promise<Session | null> {
    const value = token(c);
    if (!value) {
      if (required) throw new RequestError(401, "Log in to use private notes.");
      return null;
    }
    const db = databaseFor(c.env),
      hash = await digest(value);
    const row = await withSchema(db, () =>
      db
        .prepare(
          "SELECT token_hash,user_id,credential_version,last_seen_at FROM private_note_sessions WHERE token_hash=?",
        )
        .bind(hash)
        .first<Session>(),
    );
    if (!row || accounts.get(row.user_id)?.hash !== row.credential_version) {
      setCookie(c, "", 0);
      if (required) throw new RequestError(401, "Please log in again.");
      return null;
    }
    const now = Date.now();
    if (row.last_seen_at < now - 86400000) {
      await db
        .prepare(
          "UPDATE private_note_sessions SET last_seen_at=? WHERE token_hash=? AND last_seen_at=?",
        )
        .bind(now, hash, row.last_seen_at)
        .run();
      setCookie(c, value);
    }
    return row;
  }
  app.get("/api/account/translation-status", async (c) => {
    await session(c);
    const db = databaseFor(c.env);
    const day = Math.floor(Date.now()/86400000);
    const budget = await db.prepare("SELECT window,count FROM rate_limits WHERE key='news-translation-budget'").first();
    const states = await db.prepare('SELECT state,COUNT(*) count FROM news_translations GROUP BY state').all();
    const next = await db.prepare("SELECT MIN(next_attempt) nextAttempt FROM news_translations WHERE state='pending'").first();
    return c.json({day,budget,states:states.results,next});
  });
  app.get("/api/account/preferences", async (c) => {
    const s = (await session(c))!;
    const record = await databaseFor(c.env).prepare('SELECT record FROM preferences WHERE user_id=?').bind(s.user_id).first<string>('record');
    return c.json(record ? JSON.parse(record) : {});
  });
  app.put("/api/account/preferences", async (c) => {
    const s = (await session(c))!;
    const data = await body(c, 4096);
    if (data.owner !== s.user_id) throw new RequestError(403, 'The signed-in account changed. Reload before saving.');
    if (!['dark','light'].includes(String(data.theme)) || !['executive','terminal'].includes(String(data.mode)) || typeof data.timezone !== 'string' || data.timezone.length > 80) throw new RequestError(400, 'Invalid preferences.');
    try { new Intl.DateTimeFormat('en', {timeZone:data.timezone}).format(); } catch { throw new RequestError(400, 'Invalid timezone.'); }
    const db = databaseFor(c.env), at = new Date().toISOString();
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO users(id,created_at) VALUES(?,?)').bind(s.user_id, at),
      db.prepare('INSERT INTO preferences(user_id,record,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET record=excluded.record,updated_at=excluded.updated_at').bind(s.user_id, JSON.stringify({theme:data.theme, mode:data.mode, timezone:data.timezone}), at),
    ]);
    return c.json({ok:true});
  });
  app.get("/api/auth/session", async (c) => {
    const s = await session(c, false);
    return c.json({ user: s ? { username: s.user_id } : null });
  });
  app.post("/api/auth/login", async (c) => {
    if (
      !(await allowRequest(
        c.env.LOGIN_RATE_LIMITER,
        `login:${c.req.header("CF-Connecting-IP") ?? "unknown"}`,
      ))
    ) {
      c.header("Retry-After", "60");
      throw new RequestError(
        429,
        "Too many login attempts. Try again in a minute.",
      );
    }
    const data = await body(c, 4096);
    if (
      typeof data.username !== "string" ||
      data.username.length > 60 ||
      typeof data.password !== "string" ||
      data.password.length > 256
    )
      throw new RequestError(400, "Enter a username and password.");
    const name = data.username.trim().toLowerCase(),
      db = databaseFor(c.env),
      now = Date.now(),
      window = Math.floor(now / 600000);
    const ip = await digest(c.req.header("CF-Connecting-IP") ?? "unknown");
    for (const [key, limit] of [
      [`ip:${ip}`, 20],
      [
        `account:${ip}:${await digest(accounts.has(name) ? name : "unknown")}`,
        5,
      ],
    ] as const) {
      const count = await withSchema(db, () =>
        db
          .prepare(
            "INSERT INTO private_login_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,window=excluded.window WHERE window<>excluded.window OR count<? RETURNING count",
          )
          .bind(key, window, limit)
          .first<number>("count"),
      );
      if (count === null || count > limit) {
        c.header(
          "Retry-After",
          String(Math.ceil(((window + 1) * 600000 - now) / 1000)),
        );
        throw new RequestError(
          429,
          "Too many login attempts. Try again in a few minutes.",
        );
      }
    }
    const account = accounts.get(name),
      check = account ?? definitions[0];
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(data.password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const computed = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          hash: "SHA-256",
          salt: bytes(check.salt),
          iterations: check.iterations,
        },
        key,
        256,
      ),
    );
    const stored = bytes(check.hash);
    let difference = 0;
    for (let i = 0; i < stored.length; i++)
      difference |= stored[i] ^ computed[i];
    if (!account || difference !== 0)
      throw new RequestError(401, "Incorrect username or password.");
    const value = btoa(
      String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))),
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const old = token(c);
    await withSchema(db, async () =>
      db.batch([
        ...(old
          ? [
              db
                .prepare("DELETE FROM private_note_sessions WHERE token_hash=?")
                .bind(await digest(old)),
            ]
          : []),
        db
          .prepare(
            "INSERT INTO private_note_sessions(token_hash,user_id,credential_version,created_at,last_seen_at) VALUES(?,?,?,?,?)",
          )
          .bind(await digest(value), name, account.hash, now, now),
        db
          .prepare("DELETE FROM private_login_limits WHERE window<?")
          .bind(window - 2),
      ]),
    );
    setCookie(c, value);
    return c.json({ user: { username: name } });
  });
  app.post("/api/auth/logout", async (c) => {
    await body(c, 4096);
    const value = token(c);
    if (value) {
      const db = databaseFor(c.env);
      await withSchema(db, async () =>
        db
          .prepare("DELETE FROM private_note_sessions WHERE token_hash=?")
          .bind(await digest(value))
          .run(),
      );
    }
    setCookie(c, "", 0);
    return c.json({ ok: true });
  });
  app.post("/api/auth/logout-all", async (c) => {
    const s = (await session(c))!;
    await body(c, 4096);
    await databaseFor(c.env).prepare("DELETE FROM private_note_sessions WHERE user_id=?").bind(s.user_id).run();
    setCookie(c, "", 0);
    return c.json({ ok: true });
  });
  app.get("/api/notes", async (c) => {
    const s = (await session(c))!,
      db = databaseFor(c.env);
    const rows = await db
      .prepare(
        "SELECT id,title,version,updated_at FROM private_notes WHERE user_id=? ORDER BY updated_at DESC,id LIMIT 100",
      )
      .bind(s.user_id)
      .all<Omit<Note, "content">>();
    return c.json({
      owner: s.user_id,
      items: rows.results.map((r) => ({
        id: r.id,
        title: r.title,
        version: r.version,
        updatedAt: r.updated_at,
      })),
    });
  });
  app.get("/api/notes/:id", async (c) => {
    const s = (await session(c))!,
      db = databaseFor(c.env),
      id = noteId(c);
    const row = await db
      .prepare(
        "SELECT id,title,content,version,updated_at FROM private_notes WHERE user_id=? AND id=?",
      )
      .bind(s.user_id, id)
      .first<Note>();
    return row
      ? c.json(serialize(row, s.user_id))
      : c.json({ error: "Note not found." }, 404);
  });
  async function allowNoteWrite(c: Context<Bindings>, s: Session) {
    if (!(await allowRequest(c.env.NOTE_WRITE_LIMITER, `notes:${s.user_id}`))) {
      c.header("Retry-After", "60");
      throw new RequestError(
        429,
        "Notes are saving too quickly. Retry in a minute.",
      );
    }
  }
  app.put("/api/notes/:id", async (c) => {
    const s = (await session(c))!,
      db = databaseFor(c.env),
      id = noteId(c);
    await allowNoteWrite(c, s);
    const data = await body(c),
      version = expected(data, s);
    if (
      typeof data.title !== "string" ||
      data.title.length > 140 ||
      typeof data.content !== "string" ||
      data.content.length > 50000
    )
      throw new RequestError(
        400,
        "Use a title up to 140 characters and a note up to 50,000 characters.",
      );
    const title = data.title.trim() || "Untitled note",
      time = new Date().toISOString();
    const valid =
      "EXISTS(SELECT 1 FROM private_note_sessions WHERE token_hash=? AND user_id=? AND credential_version=?)";
    const row =
      version === 0
        ? await db
            .prepare(
              `INSERT INTO private_notes(user_id,id,title,content,version,updated_at) SELECT ?,?,?,?,1,? WHERE ${valid} AND (SELECT COUNT(*) FROM private_notes WHERE user_id=?)<100 ON CONFLICT(user_id,id) DO NOTHING RETURNING id,title,content,version,updated_at`,
            )
            .bind(
              s.user_id,
              id,
              title,
              data.content,
              time,
              s.token_hash,
              s.user_id,
              s.credential_version,
              s.user_id,
            )
            .first<Note>()
        : await db
            .prepare(
              `UPDATE private_notes SET title=?,content=?,version=version+1,updated_at=? WHERE user_id=? AND id=? AND version=? AND ${valid} RETURNING id,title,content,version,updated_at`,
            )
            .bind(
              title,
              data.content,
              time,
              s.user_id,
              id,
              version,
              s.token_hash,
              s.user_id,
              s.credential_version,
            )
            .first<Note>();
    if (!row) {
      await session(c);
      throw new RequestError(
        409,
        "This note changed elsewhere, or the 100-note limit was reached. Copy your draft before reloading.",
      );
    }
    return c.json(serialize(row, s.user_id));
  });
  app.delete("/api/notes/:id", async (c) => {
    const s = (await session(c))!,
      db = databaseFor(c.env),
      id = noteId(c);
    await allowNoteWrite(c, s);
    const data = await body(c, 4096),
      version = expected(data, s);
    const row = await db
      .prepare(
        "DELETE FROM private_notes WHERE user_id=? AND id=? AND version=? AND EXISTS(SELECT 1 FROM private_note_sessions WHERE token_hash=? AND user_id=? AND credential_version=?) RETURNING id",
      )
      .bind(
        s.user_id,
        id,
        version,
        s.token_hash,
        s.user_id,
        s.credential_version,
      )
      .first();
    if (!row) {
      await session(c);
      throw new RequestError(
        409,
        "The note changed elsewhere. Reload before deleting.",
      );
    }
    return c.json({ ok: true });
  });
  app.all("/api/auth/*", (c) => c.json({ error: "Not found." }, 404));
  return app;
}
