import { describe, expect, it, vi } from 'vitest';

import { RadioNetwork } from './fakePlatform';

import type { AppController, HostGameInput } from '@/services/appController';

const PIN = '4321';

const NEW_GAME: HostGameInput = {
  name: 'Haunted Hall',
  pointsVisible: true,
  pin: PIN,
  teams: [
    { name: 'Ghosts', color: '#6633cc' },
    { name: 'Ghouls', color: '#33cc66' },
  ],
  categories: [{ name: 'Upstairs', color: '#cc6633' }],
  tasks: [
    { title: 'Find the candle', basePoints: 10, categoryIndex: 0 },
    { title: 'Ring the bell', basePoints: 20, categoryIndex: null },
  ],
};

function gameOf(controller: AppController) {
  const { game } = controller.store.get();
  if (game === null) {
    throw new Error('no game');
  }
  return game;
}

async function hostAndJoin() {
  const network = new RadioNetwork();
  const host = await network.addDevice('host');
  const player = await network.addDevice('player');
  await expect(host.controller.hostGame(NEW_GAME)).resolves.toMatchObject({ ok: true });
  network.connect('host', 'player');
  const gameId = gameOf(host.controller).gameId;
  await vi.waitFor(() => {
    expect(player.controller.store.get().mesh.discoveredGames).toHaveLength(1);
  });
  await expect(player.controller.joinGame(gameId.toLowerCase())).resolves.toMatchObject({
    ok: true,
  });
  await vi.waitFor(() => {
    expect(player.controller.store.get().game?.tasks).toHaveLength(2);
  });
  return { network, host: host.controller, player: player.controller, playerDevice: player };
}

describe('boot', () => {
  it('creates a device identity and starts the mesh without a game', async () => {
    const network = new RadioNetwork();
    const { controller } = await network.addDevice('solo');
    const snapshot = controller.store.get();

    expect(snapshot.status).toBe('ready');
    expect(snapshot.user?.displayName).toMatch(/^Phone /u);
    expect(snapshot.activeGameId).toBeNull();
    expect(snapshot.mesh.radio).toBe('poweredOn');
    expect(snapshot.mesh.isRunning).toBe(true);
  });

  it('rejects malformed join codes', async () => {
    const network = new RadioNetwork();
    const { controller } = await network.addDevice('solo');

    await expect(controller.joinGame('abc')).resolves.toStrictEqual({
      ok: false,
      error: 'Join codes are 6 letters or digits.',
    });
  });
});

describe('hosting', () => {
  it('creates the game locally, unlocks admin mode and marks the start package pending', async () => {
    const network = new RadioNetwork();
    const { controller } = await network.addDevice('host');

    await expect(controller.hostGame(NEW_GAME)).resolves.toMatchObject({ ok: true });

    const snapshot = controller.store.get();

    expect(snapshot.game?.name).toBe('Haunted Hall');
    expect(snapshot.game?.teams.map((team) => team.name)).toStrictEqual(['Ghosts', 'Ghouls']);
    expect(snapshot.isAdminUnlocked).toBe(true);
    expect(snapshot.pendingEventIds.size).toBe(snapshot.game?.eventCount);
  });

  it('refuses a PIN that is too short', async () => {
    const network = new RadioNetwork();
    const { controller } = await network.addDevice('host');

    await expect(controller.hostGame({ ...NEW_GAME, pin: '12' })).resolves.toMatchObject({
      ok: false,
    });
  });
});

describe('playing over the mesh', () => {
  it('syncs a joining player and clears the host pending set once confirmed', async () => {
    const { host, player } = await hostAndJoin();

    expect(player.store.get().game).toStrictEqual(host.store.get().game);

    await vi.waitFor(() => {
      expect(host.store.get().pendingEventIds.size).toBe(0);
    });
  });

  it('propagates a claim back to the host', async () => {
    const { host, player } = await hostAndJoin();
    const team = gameOf(player).teams.find((candidate) => candidate.name === 'Ghouls')!;
    const task = gameOf(player).tasks[0]!;

    await expect(player.claimTask(task.id)).resolves.toMatchObject({ ok: false });
    await expect(player.selectTeam(team.id)).resolves.toMatchObject({ ok: true });
    await expect(player.claimTask(task.id)).resolves.toMatchObject({ ok: true });
    expect(player.store.get().pendingEventIds.size).toBe(1);

    await vi.waitFor(() => {
      expect(gameOf(host).tasks[0]?.winner?.teamId).toBe(team.id);
    });
    await vi.waitFor(() => {
      expect(player.store.get().pendingEventIds.size).toBe(0);
    });

    await expect(player.claimTask(task.id)).resolves.toMatchObject({ ok: false });
  });

  it('lets a second phone act as admin after unlocking with the host PIN', async () => {
    const { host, player } = await hostAndJoin();
    const team = gameOf(player).teams[0]!;

    const rename = async (name: string) =>
      player.runAdminCommand({ kind: 'rename_team', teamId: team.id, name });

    await expect(rename('X')).resolves.toMatchObject({ ok: false });
    expect(player.unlockAdmin('0000').ok).toBe(false);
    expect(player.unlockAdmin(PIN).ok).toBe(true);
    await expect(rename('Phantoms')).resolves.toMatchObject({ ok: true });

    await vi.waitFor(() => {
      expect(gameOf(host).teams.find((candidate) => candidate.id === team.id)?.name).toBe(
        'Phantoms',
      );
    });

    expect(gameOf(host).version).toBe('1.0.1');
  });
});

describe('persistence', () => {
  it('restores the active game, team and chain after a restart', async () => {
    const { player, playerDevice } = await hostAndJoin();
    const team = gameOf(player).teams[1]!;
    await player.selectTeam(team.id);
    const before = player.store.get();

    const restarted = await playerDevice.restart();
    const after = restarted.store.get();

    expect(after.user).toStrictEqual(before.user);
    expect(after.activeGameId).toBe(before.activeGameId);
    expect(after.selectedTeamId).toBe(team.id);
    expect(after.game).toStrictEqual(before.game);
  });
});
