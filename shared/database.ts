// CIO uses this deliberately small SQL surface. D1 bindings and the libSQL
// adapter both implement it, keeping storage choice out of research logic.
export interface DatabaseResult<T = unknown> {
  success: boolean;
  results: T[];
  meta: { changes: number };
}
export interface DatabaseStatement {
  bind(...values: unknown[]): DatabaseStatement;
  first<T = unknown>(column?: string): Promise<T | null>;
  all<T = unknown>(): Promise<DatabaseResult<T>>;
  run(): Promise<DatabaseResult>;
}
export interface Database {
  prepare(sql: string): DatabaseStatement;
  batch(statements: DatabaseStatement[]): Promise<DatabaseResult[]>;
}
