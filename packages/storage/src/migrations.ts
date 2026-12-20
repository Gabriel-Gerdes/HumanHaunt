import { z } from 'zod';

import type { SqlDriver } from './driver';

export interface Migration {
  readonly version: number;
  readonly description: string;
  readonly sql: string;
}

/**
 * Append-only list of schema migrations. Never edit a shipped migration; add a new one.
 * The event log is the source of truth; everything else here is local bookkeeping.
 */
export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    description: 'Event chain, hard-write blocks, peers, local identity and settings',
    sql: `
      CREATE TABLE events (
        id TEXT PRIMARY KEY NOT NULL,
        game_id TEXT NOT NULL,
        game_version TEXT NOT NULL,
        type TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        received_at INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        hash TEXT,
        source TEXT NOT NULL CHECK (source IN ('local', 'peer', 'seed', 'admin'))
      ) STRICT;
      CREATE INDEX events_game_order ON events (game_id, created_at, id);

      CREATE TABLE hard_write_blocks (
        id TEXT PRIMARY KEY NOT NULL,
        game_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        event_ids_json TEXT NOT NULL,
        source_event_id TEXT NOT NULL REFERENCES events (id)
      ) STRICT;

      CREATE TABLE sync_state (
        peer_id TEXT PRIMARY KEY NOT NULL,
        peer_name TEXT NOT NULL,
        last_seen_at INTEGER NOT NULL,
        last_event_count INTEGER NOT NULL,
        last_handshake_at INTEGER
      ) STRICT;

      CREATE TABLE users (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL
      ) STRICT;

      CREATE TABLE settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      ) STRICT;
    `,
  },
];

const UserVersionRow = z.object({ user_version: z.number().int() });

export async function readSchemaVersion(driver: SqlDriver): Promise<number> {
  const [row] = await driver.all('PRAGMA user_version');
  return UserVersionRow.parse(row).user_version;
}

/** Applies every pending migration in order, each in its own transaction. */
export async function migrate(
  driver: SqlDriver,
  migrations: readonly Migration[] = MIGRATIONS,
): Promise<number> {
  await driver.exec('PRAGMA foreign_keys = ON');
  let current = await readSchemaVersion(driver);
  const pending = migrations
    .filter((migration) => migration.version > current)
    .toSorted((a, b) => a.version - b.version);
  for (const migration of pending) {
    await driver.transaction(async () => {
      await driver.exec(migration.sql);
      await driver.exec(`PRAGMA user_version = ${String(migration.version)}`);
    });
    current = migration.version;
  }
  return current;
}
