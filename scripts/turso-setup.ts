import { readFileSync, readdirSync } from "node:fs";
import { databaseFor, TursoDatabase } from "../worker/database";
import type { Env } from "../shared/types";
import { initializeTursoSchema } from "./turso-schema";
import { Store } from "../worker/store";
try {
  const db = databaseFor({
    DATABASE_PROVIDER: "turso",
    TURSO_DATABASE_URL: process.env.TURSO_DATABASE_URL,
    TURSO_AUTH_TOKEN: process.env.TURSO_AUTH_TOKEN,
  } as Env) as TursoDatabase;
  const files = readdirSync(new URL("../migrations/", import.meta.url))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  await initializeTursoSchema(
    db.client,
    files.map((f) =>
      readFileSync(new URL("../migrations/" + f, import.meta.url), "utf8"),
    ),
  );
  await new Store(db).initializeSources();
  const rows = await db
    .prepare("SELECT COUNT(*) n FROM sources")
    .first<number>("n");
  console.log(
    `Turso schema ready; ${rows} configured sources. D1 was not modified.`,
  );
  db.client.close();
} catch {
  console.error(
    "Turso setup failed. Check the encrypted credentials and database access; no credentials are printed.",
  );
  process.exitCode = 1;
}
