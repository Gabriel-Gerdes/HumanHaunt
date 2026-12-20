export type SqlValue = string | number | null | Uint8Array;
export type SqlRow = Readonly<Record<string, SqlValue>>;

/** Minimal async SQLite surface. Implemented by expo-sqlite in the app and node:sqlite in tests. */
export interface SqlDriver {
  /** Executes one or more statements without parameters (migrations, PRAGMAs). */
  readonly exec: (sql: string) => Promise<void>;
  readonly run: (
    sql: string,
    parameters?: readonly SqlValue[],
  ) => Promise<{ readonly changes: number }>;
  readonly all: (sql: string, parameters?: readonly SqlValue[]) => Promise<readonly SqlRow[]>;
  /** Runs `work` inside a transaction, rolling back if it throws. */
  readonly transaction: <T>(work: () => Promise<T>) => Promise<T>;
}
