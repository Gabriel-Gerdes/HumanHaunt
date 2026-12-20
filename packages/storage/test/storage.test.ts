import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GameEventSchema, computeEventHash } from '@humanhaunt/core';

import { EventRepository } from '../src/eventRepository';
import { LocalRepository } from '../src/localRepository';
import { MIGRATIONS, migrate, readSchemaVersion } from '../src/migrations';
import { createNodeSqliteDriver } from '../testing/nodeSqliteDriver';

import type { GameEvent } from '@humanhaunt/core';

const GAME_ID = 'HH2026';

function event(
  id: string,
  createdAt: number,
  overrides: Partial<{ hash: boolean; gameId: string }> = {},
): GameEvent {
  const body = GameEventSchema.parse({
    id,
    type: 'admin_team_added',
    gameId: overrides.gameId ?? GAME_ID,
    gameVersion: '1.0.0',
    createdAt,
    userId: 'central-command',
    payload: { teamId: `team-${id}`, name: `Team ${id}`, color: '#123456', sortOrder: 1 },
  });
  return overrides.hash === true ? { ...body, hash: computeEventHash(body) } : body;
}

describe('storage', () => {
  let driver: ReturnType<typeof createNodeSqliteDriver>;

  beforeEach(async () => {
    driver = createNodeSqliteDriver();
    await migrate(driver);
  });

  afterEach(() => {
    driver.close();
  });

  it('migrates to the latest schema exactly once', async () => {
    await expect(readSchemaVersion(driver)).resolves.toBe(MIGRATIONS.at(-1)?.version);
    await expect(migrate(driver)).resolves.toBe(MIGRATIONS.at(-1)?.version);
  });

  it('inserts events idempotently and returns them in replay order', async () => {
    const events = new EventRepository(driver);
    const first = await events.insert(
      [event('b', 20), event('a', 10, { hash: true })],
      'peer',
      100,
    );
    const second = await events.insert([event('a', 10, { hash: true })], 'peer', 200);

    const loaded = await events.loadGame(GAME_ID);

    expect(first).toBe(2);
    expect(second).toBe(0);
    expect(loaded.map((stored) => stored.id)).toStrictEqual(['a', 'b']);
    await expect(events.count(GAME_ID)).resolves.toBe(2);
  });

  it('round-trips events exactly, including hashes', async () => {
    const events = new EventRepository(driver);
    const original = event('a', 10, { hash: true });
    await events.insert([original], 'local', 100);

    await expect(events.loadGame(GAME_ID)).resolves.toStrictEqual([original]);
    await expect(events.localEventIds(GAME_ID)).resolves.toStrictEqual(['a']);
  });

  it('skips rows that no longer validate instead of crashing the app', async () => {
    const events = new EventRepository(driver);
    await events.insert([event('a', 10)], 'peer', 100);
    await driver.run("UPDATE events SET payload_json = '{\"teamId\":1}' WHERE id = 'a'");

    await expect(events.loadGame(GAME_ID)).resolves.toStrictEqual([]);
  });

  it('records hard-write blocks when the hard-write event is stored', async () => {
    const events = new EventRepository(driver);
    const hardWrite = GameEventSchema.parse({
      id: 'hw',
      type: 'admin_hard_write',
      gameId: GAME_ID,
      gameVersion: '1.0.0',
      createdAt: 30,
      userId: 'central-command',
      payload: { blockId: 'block-1', eventIds: ['a'] },
    });
    await events.insert([event('a', 10), hardWrite], 'seed', 100);
    const blocks = await driver.all('SELECT id, source_event_id FROM hard_write_blocks');

    expect(blocks).toStrictEqual([{ id: 'block-1', source_event_id: 'hw' }]);
  });
});

describe('local repository', () => {
  let driver: ReturnType<typeof createNodeSqliteDriver>;

  beforeEach(async () => {
    driver = createNodeSqliteDriver();
    await migrate(driver);
  });

  afterEach(() => {
    driver.close();
  });

  it('creates the local user once and keeps it across launches', async () => {
    const local = new LocalRepository(driver);
    const created = await local.ensureLocalUser({ id: 'user-1', name: 'Ghost', createdAt: 1 });
    const again = await local.ensureLocalUser({ id: 'user-2', name: 'Other', createdAt: 2 });

    expect(again).toStrictEqual(created);
  });

  it('stores and clears settings', async () => {
    const local = new LocalRepository(driver);
    await local.setSetting('selected_team_id', 'team-1');

    await expect(local.getSetting('selected_team_id')).resolves.toBe('team-1');

    await local.setSetting('selected_team_id', null);

    await expect(local.getSetting('selected_team_id')).resolves.toBeNull();
  });

  it('tracks peers and the latest handshake without losing older handshakes', async () => {
    const local = new LocalRepository(driver);

    await expect(local.lastHandshakeAt()).resolves.toBeNull();

    await local.recordPeer({
      peerId: 'p1',
      peerName: 'P1',
      lastSeenAt: 10,
      lastEventCount: 3,
      lastHandshakeAt: 10,
    });
    await local.recordPeer({
      peerId: 'p1',
      peerName: 'P1',
      lastSeenAt: 20,
      lastEventCount: 4,
      lastHandshakeAt: null,
    });
    await local.recordPeer({
      peerId: 'p2',
      peerName: 'P2',
      lastSeenAt: 15,
      lastEventCount: 1,
      lastHandshakeAt: 15,
    });

    const peers = await local.listPeers();

    await expect(local.lastHandshakeAt()).resolves.toBe(15);
    expect(peers.map((peer) => [peer.peerId, peer.lastHandshakeAt])).toStrictEqual([
      ['p1', 10],
      ['p2', 15],
    ]);
  });
});
