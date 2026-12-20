import { openDatabaseAsync } from 'expo-sqlite';

import type { SqlDriver, SqlRow, SqlValue } from '@humanhaunt/storage';

function toSqlValue(value: unknown): SqlValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  throw new TypeError(`Unexpected SQLite value of type ${typeof value}`);
}

function toRow(row: unknown): SqlRow {
  if (typeof row !== 'object' || row === null) {
    throw new TypeError('Expected a SQLite row object');
  }
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, toSqlValue(value)]));
}

/** expo-sqlite implementation of the storage driver. */
export async function openExpoSqliteDriver(name = 'humanhaunt.db'): Promise<SqlDriver> {
  const database = await openDatabaseAsync(name);
  await database.execAsync('PRAGMA journal_mode = WAL');
  return {
    exec: async (sql) => {
      await database.execAsync(sql);
    },
    run: async (sql, parameters = []) => {
      const result = await database.runAsync(sql, [...parameters]);
      return { changes: result.changes };
    },
    all: async (sql, parameters = []) => {
      const rows = await database.getAllAsync<unknown>(sql, [...parameters]);
      return rows.map((row) => toRow(row));
    },
    transaction: async (work) => {
      await database.execAsync('BEGIN');
      try {
        const result = await work();
        await database.execAsync('COMMIT');
        return result;
      } catch (error) {
        await database.execAsync('ROLLBACK');
        throw error;
      }
    },
  };
}
