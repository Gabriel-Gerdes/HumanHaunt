import { describe, expect, it } from 'vitest';

import { stampEvent } from '@humanhaunt/core';

import { GAME, TestNetwork, claimFirstTask, contextFor, seedGame, stateOf } from './harness';

describe('inventory-first handshake', () => {
  it('syncs a fresh node from a neighbour and converges on the same compacted inventory', async () => {
    const network = new TestNetwork();
    const host = network.addNode('host');
    const player = network.addNode('player');
    await host.store.addLocal(seedGame(network.time));

    await network.connect(host, player);
    await network.settle();

    expect(player.store.size).toBe(host.store.size);
    expect(stateOf(player.store)).toStrictEqual(stateOf(host.store));

    const [hostInventory, playerInventory] = await Promise.all([
      host.store.inventory(),
      player.store.inventory(),
    ]);

    expect(playerInventory.digest).toBe(hostInventory.digest);
    expect(playerInventory.blockIds).toHaveLength(1);
    expect(playerInventory.eventIds).toStrictEqual([]);
  });

  it('records a completed handshake for each peer', async () => {
    const network = new TestNetwork();
    const a = network.addNode('a');
    const b = network.addNode('b');
    await network.connect(a, b);
    await network.settle();

    expect(a.peers().map((peer) => peer.lastHandshakeAt)).toStrictEqual([network.time.now()]);
    expect(b.peers()[0]?.nodeId).toBe('a');
  });

  it('works over tiny link MTUs through fragmentation', async () => {
    const network = new TestNetwork();
    const host = network.addNode('host');
    const player = network.addNode('player');
    await host.store.addLocal(seedGame(network.time, 15));

    await network.connect(host, player, 20);
    await network.settle();

    expect(player.store.size).toBe(host.store.size);
  });
});

describe('offline conflict reconciliation (design doc example)', () => {
  it('keeps both claims and both phones pick the earliest claim as winner', async () => {
    const network = new TestNetwork();
    const phoneA = network.addNode('phone-a');
    const phoneB = network.addNode('phone-b');
    const seed = seedGame(network.time);
    await phoneA.store.addLocal(seed);
    await phoneB.store.addLocal(seed);

    network.time.advance(60_000);
    await phoneA.store.addLocal([claimFirstTask(phoneA.store, 'user-a', network.time, 0)]);
    network.time.advance(120_000);
    await phoneB.store.addLocal([claimFirstTask(phoneB.store, 'user-b', network.time, 1)]);

    expect(stateOf(phoneA.store).teams[0]?.name).toBe('Ghosts');
    expect(stateOf(phoneB.store).teams[0]?.name).toBe('Ghouls');

    await network.connect(phoneA, phoneB);
    await network.settle();

    const stateA = stateOf(phoneA.store);

    expect(stateA).toStrictEqual(stateOf(phoneB.store));
    expect(stateA.teams[0]?.name).toBe('Ghosts');
    expect(stateA.tasks.find((task) => task.claimEventIds.length === 2)).toBeDefined();
  });
});

describe('multi-hop relay', () => {
  it('relays a new claim across a line of phones that are not directly connected', async () => {
    const network = new TestNetwork();
    const [a, b, c] = ['a', 'b', 'c'].map((id) => network.addNode(id));
    const seed = seedGame(network.time);
    await a!.store.addLocal(seed);
    await network.connect(a!, b!);
    await network.connect(b!, c!);
    await network.settle();

    const claim = claimFirstTask(a!.store, 'user-a', network.time);
    await a!.store.addLocal([claim]);
    a!.node.publish([claim]);
    await network.settle();

    expect(c!.store.has(claim.id)).toBe(true);
    expect(stateOf(c!.store)).toStrictEqual(stateOf(a!.store));
  });

  it('confirms a local claim to its author once a neighbour has fetched it', async () => {
    const network = new TestNetwork();
    const a = network.addNode('a');
    const b = network.addNode('b');
    await a.store.addLocal(seedGame(network.time));
    await network.connect(a, b);
    await network.settle();
    const claim = claimFirstTask(a.store, 'user-a', network.time);
    await a.store.addLocal([claim]);

    expect(a.confirmed).not.toContain(claim.id);

    a.node.publish([claim]);
    await network.settle();

    expect(a.confirmed).toContain(claim.id);
  });

  it('never stores or relays events that fail admission', async () => {
    const network = new TestNetwork();
    const [a, b, c] = ['a', 'b', 'c'].map((id) => network.addNode(id));
    const seed = seedGame(network.time);
    await Promise.all([a!.store.addLocal(seed), b!.store.addLocal(seed), c!.store.addLocal(seed)]);
    const rogue = stampEvent(
      { type: 'admin_settings_updated', payload: { pointsVisible: false } },
      contextFor('rogue-player', network.time),
      { gameVersion: '1.1.0', createdAt: network.time.now() },
    );
    expect(rogue.ok).toBe(true);

    const rogueEvent = rogue.ok ? rogue.value : seed[0]!;
    a!.store.load([rogueEvent]);

    await network.connect(a!, b!);
    await network.connect(b!, c!);
    await network.settle();

    expect(b!.store.has(rogueEvent.id)).toBe(false);
    expect(c!.store.has(rogueEvent.id)).toBe(false);
  });
});

describe('periodic sync checks', () => {
  it('heals a missed announcement on the next digest check', async () => {
    const network = new TestNetwork();
    const a = network.addNode('a');
    const b = network.addNode('b');
    await a.store.addLocal(seedGame(network.time));
    await network.connect(a, b);
    await network.settle();

    const claim = claimFirstTask(a.store, 'user-a', network.time);
    await a.store.addLocal([claim]);
    await network.settle();

    expect(b.store.has(claim.id)).toBe(false);

    await network.settle(20_000);

    expect(b.store.has(claim.id)).toBe(true);
  });
});

describe('games and links', () => {
  it('lets a fresh device discover a nearby game, then sync once it joins', async () => {
    const network = new TestNetwork();
    const host = network.addNode('host');
    const fresh = network.addNode('fresh', { game: null });
    await host.store.addLocal(seedGame(network.time));
    await network.connect(host, fresh);
    await network.settle();

    expect(fresh.discovered).toStrictEqual([{ ...GAME, nodeId: 'host' }]);
    expect(fresh.store.size).toBe(0);

    await fresh.joinGame(GAME);
    await network.settle();

    expect(fresh.store.size).toBe(host.store.size);
  });

  it('does not exchange events between different games', async () => {
    const network = new TestNetwork();
    const host = network.addNode('host');
    const other = network.addNode('other', { game: { gameId: 'OTHER1', gameName: 'Other' } });
    await host.store.addLocal(seedGame(network.time));
    await network.connect(host, other);
    await network.settle();

    expect(other.store.size).toBe(0);
  });

  it('keeps exactly one link when two phones connect to each other twice', async () => {
    const network = new TestNetwork();
    const a = network.addNode('a');
    const b = network.addNode('b');
    await network.connect(a, b);
    await network.connect(b, a);
    await network.settle();

    expect(a.peers()).toHaveLength(1);
    expect(b.peers()).toHaveLength(1);
  });
});
