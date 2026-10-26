import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
const resetters = new WeakMap<D1Database,(limit:number)=>void>();
export function resetQueryBudget(db:D1Database,limit=50){resetters.get(db)!(limit);}
export function testDatabase(queryLimit = Infinity): D1Database {
  const sqlite = new DatabaseSync(":memory:");
  const directory = new URL("../../migrations/", import.meta.url);
  for (const file of readdirSync(directory)
    .filter((f) => f.endsWith(".sql"))
    .sort())
    sqlite.exec(readFileSync(new URL(file, directory), "utf8"));
  let queries = 0;
  const consume = () => {
    if (++queries > queryLimit)
      throw new Error("D1 invocation query limit exceeded");
  };
  const prepare = (sql: string) => {
    let values: any[] = [];
    const execute = () => {
      const out = sqlite.prepare(sql).run(...values);
      return {
        success: true,
        results: [],
        meta: { changes: Number(out.changes) },
      };
    };
    const statement = {
      bind(...args: any[]) {
        values = args;
        return statement;
      },
      async first(column?: string) {
        consume();
        const row = sqlite.prepare(sql).get(...values) as any;
        return column ? (row?.[column] ?? null) : (row ?? null);
      },
      async all() {
        consume();
        return {
          success: true,
          results: sqlite.prepare(sql).all(...values),
          meta: {},
        };
      },
      async run() {
        consume();
        return execute();
      },
      runInBatch: execute,
    };
    return statement;
  };
  const db = {
    prepare,
    async batch(statements: any[]) {
      // D1 counts a batch as one API call against its invocation query limit.
      consume();
      sqlite.exec("BEGIN");
      try {
        const result = [];
        for (const s of statements) result.push(s.runInBatch());
        sqlite.exec("COMMIT");
        return result;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
  } as unknown as D1Database;
  resetters.set(db,limit=>{queries=0;queryLimit=limit;});
  return db;
}
