import type { Database, DatabaseStatement, DatabaseResult } from '../shared/database';
// Counters only: stop at a wave boundary, never halfway through a transaction.
// Returned row counts are NOT billed scanned-row counts; report that distinction.
export class MeteredDatabase implements Database {
  calls = 0;
  changes = 0;
  constructor(readonly inner: Database) {}
  record(result: DatabaseResult) { this.changes += Number(result.meta.changes) || 0; }
  prepare(sql: string): DatabaseStatement { return new MeteredStatement(this, this.inner.prepare(sql)); }
  async batch(statements: DatabaseStatement[]) {
    const inner = statements.map(s => {
      if (!(s instanceof MeteredStatement) || s.owner !== this) throw Error('Foreign statement');
      return s.inner;
    });
    this.calls++;
    const results = await this.inner.batch(inner);
    for (const result of results) this.record(result);
    return results;
  }
}
class MeteredStatement implements DatabaseStatement {
  constructor(readonly owner: MeteredDatabase, readonly inner: DatabaseStatement) {}
  bind(...values: unknown[]) { return new MeteredStatement(this.owner, this.inner.bind(...values)); }
  async first<T = unknown>(column?: string): Promise<T | null> {
    this.owner.calls++; return this.inner.first<T>(column);
  }
  async all<T = unknown>(): Promise<DatabaseResult<T>> {
    this.owner.calls++; const result = await this.inner.all<T>(); this.owner.record(result); return result;
  }
  async run() { this.owner.calls++; const result = await this.inner.run(); this.owner.record(result); return result; }
}
