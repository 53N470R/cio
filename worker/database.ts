import {
  createClient,
  type Client,
  type InValue,
  type ResultSet,
} from "@libsql/client/web";
import type {
  Database,
  DatabaseStatement,
  DatabaseResult,
} from "../shared/database";
import type { Env } from "../shared/types";

function result<T = unknown>(rs: ResultSet): DatabaseResult<T> {
  return {
    success: true,
    results: rs.rows.map((row) =>
      Object.fromEntries(rs.columns.map((name, i) => [name, row[i]])),
    ) as T[],
    meta: { changes: rs.rowsAffected },
  };
}
function value(input: unknown): InValue {
  if (
    input === null ||
    typeof input === "string" ||
    typeof input === "bigint" ||
    input instanceof ArrayBuffer ||
    input instanceof Uint8Array
  )
    return input;
  if (typeof input === "number" && Number.isFinite(input)) return input;
  if (typeof input === "boolean") return input ? 1 : 0;
  throw new Error("Unsupported database parameter");
}
class TursoStatement implements DatabaseStatement {
  constructor(
    readonly owner: TursoDatabase,
    readonly sql: string,
    readonly args: InValue[] = [],
  ) {}
  bind(...values: unknown[]): TursoStatement {
    return new TursoStatement(this.owner, this.sql, values.map(value));
  }
  async all<T = unknown>(): Promise<DatabaseResult<T>> {
    return result<T>(
      await this.owner.client.execute({ sql: this.sql, args: this.args }),
    );
  }
  async first<T = unknown>(column?: string): Promise<T | null> {
    const row = (await this.all<Record<string, unknown>>()).results[0];
    return (
      row ? (column === undefined ? row : (row[column] ?? null)) : null
    ) as T | null;
  }
  async run(): Promise<DatabaseResult> {
    return this.all();
  }
}
export class TursoDatabase implements Database {
  constructor(readonly client: Client) {}
  prepare(sql: string): DatabaseStatement {
    return new TursoStatement(this, sql);
  }
  async batch(statements: DatabaseStatement[]): Promise<DatabaseResult[]> {
    const input = statements.map((s) => {
      if (!(s instanceof TursoStatement) || s.owner !== this)
        throw new Error("Database batch contains a foreign statement");
      return { sql: s.sql, args: s.args };
    });
    if (!input.length) return [];
    // libSQL write batches run in one ordered transaction and roll back on error.
    // Never retry a write here: transport failure can leave commit state unknown.
    return (await this.client.batch(input, "write")).map((rs) => result(rs));
  }
}
export function databaseFor(env: Env): Database {
  if (!env.DATABASE_PROVIDER || env.DATABASE_PROVIDER === "d1") {
    if (!env.DB) throw new Error("D1 database configuration is missing");
    return env.DB;
  }
  if (env.DATABASE_PROVIDER !== "turso")
    throw new Error("Unsupported database provider");
  try {
    const url = new URL(env.TURSO_DATABASE_URL ?? "");
    if (
      !["https:", "libsql:"].includes(url.protocol) ||
      !url.hostname.endsWith(".turso.io") ||
      url.username ||
      url.password ||
      url.port ||
      (url.pathname && url.pathname !== "/") ||
      url.search ||
      url.hash ||
      !env.TURSO_AUTH_TOKEN?.trim()
    )
      throw Error();
    return new TursoDatabase(
      createClient({
        url: url.toString(),
        authToken: env.TURSO_AUTH_TOKEN,
        intMode: "number",
      }),
    );
  } catch {
    throw new Error("Turso database configuration is missing or invalid");
  }
}
