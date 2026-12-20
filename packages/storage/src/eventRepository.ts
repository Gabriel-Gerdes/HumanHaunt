import { z } from 'zod';

import { parseGameEvent } from '@humanhaunt/core';

import type { SqlDriver, SqlValue } from './driver';
import type { GameEvent } from '@humanhaunt/core';

export type EventSource = 'local' | 'peer' | 'seed' | 'admin';

const EventRow = z.object({
  id: z.string(),
  game_id: z.string(),
  game_version: z.string(),
  type: z.string(),
  created_at: z.number(),
  user_id: z.string(),
  payload_json: z.string(),
  hash: z.string().nullable(),
});

const CountRow = z.object({ count: z.number().int() });

const INSERT_EVENT = `
  INSERT OR IGNORE INTO events
    (id, game_id, game_version, type, created_at, received_at, user_id, payload_json, hash, source)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

const INSERT_BLOCK = `
  INSERT OR IGNORE INTO hard_write_blocks (id, game_id, created_at, event_ids_json, source_event_id)
  VALUES (?, ?, ?, ?, ?)`;

function eventParameters(event: GameEvent, source: EventSource, receivedAt: number): SqlValue[] {
  return [
    event.id,
    event.gameId,
    event.gameVersion,
    event.type,
    event.createdAt,
    receivedAt,
    event.userId,
    JSON.stringify(event.payload),
    event.hash ?? null,
    source,
  ];
}

function rowToEvent(row: unknown): GameEvent | null {
  const parsed = EventRow.safeParse(row);
  if (!parsed.success) {
    return null;
  }
  const { id, game_id, game_version, type, created_at, user_id, payload_json, hash } = parsed.data;
  let payload: unknown;
  try {
    payload = JSON.parse(payload_json);
  } catch {
    return null;
  }
  const envelope = {
    id,
    type,
    gameId: game_id,
    gameVersion: game_version,
    createdAt: created_at,
    userId: user_id,
    payload,
    ...(hash !== null && { hash }),
  };
  const result = parseGameEvent(envelope);
  return result.ok ? result.value : null;
}

/** Append-only access to the canonical event chain. */
export class EventRepository {
  constructor(private readonly driver: SqlDriver) {}

  /** Idempotently inserts events by ID; returns how many rows were new. */
  async insert(
    events: readonly GameEvent[],
    source: EventSource,
    receivedAt: number,
  ): Promise<number> {
    if (events.length === 0) {
      return 0;
    }
    return this.driver.transaction(async () => {
      let inserted = 0;
      for (const event of events) {
        const { changes } = await this.driver.run(
          INSERT_EVENT,
          eventParameters(event, source, receivedAt),
        );
        inserted += changes;
        if (event.type === 'admin_hard_write') {
          await this.driver.run(INSERT_BLOCK, [
            event.payload.blockId,
            event.gameId,
            event.createdAt,
            JSON.stringify(event.payload.eventIds),
            event.id,
          ]);
        }
      }
      return inserted;
    });
  }

  /** Loads and re-validates every stored event for a game. Corrupt rows are skipped. */
  async loadGame(gameId: string): Promise<GameEvent[]> {
    const rows = await this.driver.all(
      'SELECT * FROM events WHERE game_id = ? ORDER BY created_at, id',
      [gameId],
    );
    return rows.flatMap((row) => rowToEvent(row) ?? []);
  }

  async count(gameId: string): Promise<number> {
    const [row] = await this.driver.all('SELECT COUNT(*) AS count FROM events WHERE game_id = ?', [
      gameId,
    ]);
    return CountRow.parse(row).count;
  }

  /** Events created on this device, for diagnostics ("pending mesh propagation"). */
  async localEventIds(gameId: string): Promise<string[]> {
    const rows = await this.driver.all(
      "SELECT id FROM events WHERE game_id = ? AND source IN ('local', 'admin')",
      [gameId],
    );
    return rows.map((row) => z.object({ id: z.string() }).parse(row).id);
  }
}
