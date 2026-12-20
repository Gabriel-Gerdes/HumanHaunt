import { DatabaseSync } from 'node:sqlite';

import type { SqlDriver, SqlRow, SqlValue } from '../src/driver';

function toSqlValue(value: unknown): SqlValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  throw new TypeError(`Unsupported SQLite value: ${typeof value}`);
}

/** node:sqlite implementation of the storage driver, so SQL is exercised for real in tests. */
export function createNodeSqliteDriver(
  path = ':memory:',
): SqlDriver & { readonly close: () => void } {
  const database = new DatabaseSync(path);
  return {
    exec: async (sql) => {
      database.exec(sql);
    },
    run: async (sql, parameters = []) => {
      const result = database.prepare(sql).run(...parameters);
      return { changes: Number(result.changes) };
    },
    all: async (sql, parameters = []) =>
      database
        .prepare(sql)
        .all(...parameters)
        .map((row): SqlRow =>
          Object.fromEntries(Object.entries(row).map(([key, value]) => [key, toSqlValue(value)])),
        ),
    transaction: async (work) => {
      database.exec('BEGIN');
      try {
        const result = await work();
        database.exec('COMMIT');
        return result;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => {
      database.close();
    },
  };
}
