import type { Client } from "@libsql/client";
export async function initializeTursoSchema(
  client: Client,
  migrations: string[],
) {
  // These versioned CIO migrations create schema and replace one obsolete index.
  // Validate that assumption instead of accepting arbitrary setup SQL.
  const statements = migrations
    .flatMap((sql) =>
      sql
        .replace(/^\s*--.*$/gm, "")
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean),
    )
    .filter((s) => !/^PRAGMA foreign_keys\s*=\s*ON$/i.test(s));
  if (statements.some((s) => !/^CREATE (?:TABLE|INDEX)\b/i.test(s) && !/^DROP INDEX IF EXISTS sources_probe_due$/i.test(s)))
    throw Error("Unsupported schema migration; manual review required");
  await client.batch(
    statements.map((sql) => ({
      sql: sql.replace(/^CREATE (TABLE|INDEX)\b(?!\s+IF\s+NOT\s+EXISTS\b)/i, "CREATE $1 IF NOT EXISTS"),
      args: [],
    })),
    "write",
  );
  const violations = await client.execute("PRAGMA foreign_key_check");
  if (violations.rows.length) throw Error("Schema integrity check failed");
}
