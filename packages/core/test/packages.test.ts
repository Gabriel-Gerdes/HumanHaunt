import { describe, expect, it } from 'vitest';

import { createAdminPackage, createGamePackage } from '../src/admin/packages';
import { hashAdminPin, isCorrectAdminPin } from '../src/admin/pin';
import { createClaim } from '../src/events/factory';
import { hasValidHash } from '../src/events/hash';
import { buildGameState } from '../src/state/buildGameState';

import { ADMIN_ID, ADMIN_PIN, GAME_ID, T0, contextFor, manualClock } from './fixtures';

import type { GameEvent } from '../src/events/schemas';
import type { GameState } from '../src/state/types';

function newGame(): { readonly events: GameEvent[]; readonly state: GameState } {
  const result = createGamePackage(
    {
      name: 'Human Haunt',
      pointsVisible: false,
      adminPinHash: hashAdminPin(GAME_ID, ADMIN_PIN),
      teams: [
        { name: 'Ghosts', color: '#6633cc' },
        { name: 'Ghouls', color: '#33cc66' },
      ],
      categories: [{ name: 'Photo', color: '#ffaa00' }],
      tasks: [
        { title: 'Photo with a skeleton', basePoints: 10, categoryIndex: 0 },
        { title: 'Find the black cat', basePoints: 5, categoryIndex: null },
      ],
    },
    contextFor(ADMIN_ID),
  );
  if (!result.ok) {
    throw new Error(JSON.stringify(result.error));
  }
  const state = buildGameState(result.value, { gameId: GAME_ID });
  if (state === null) {
    throw new Error('expected state');
  }
  return { events: result.value, state };
}

describe('game start package', () => {
  it('creates hashed creation events sealed by a hard-write block', () => {
    const { events, state } = newGame();
    const seal = events.at(-1);

    expect(events.every((event) => event.hash !== undefined && hasValidHash(event))).toBe(true);
    expect(seal?.type).toBe('admin_hard_write');
    expect(state.hardWriteBlocks[0]?.eventIds).toHaveLength(events.length - 1);
    expect(state.tasks).toHaveLength(2);
    expect(state.rejections).toStrictEqual([]);
    expect(state.version).toBe('1.0.0');
  });

  it('verifies the admin PIN against the game', () => {
    const { state } = newGame();

    expect(isCorrectAdminPin(state, ADMIN_PIN)).toBe(true);
    expect(isCorrectAdminPin(state, '0000')).toBe(false);
  });
});

describe('admin packages', () => {
  it('bumps the version by the highest impact in the package', () => {
    const { events, state } = newGame();
    const [team] = state.teams;
    const result = createAdminPackage(
      state,
      [{ type: 'admin_team_renamed', payload: { teamId: team!.id, name: 'Specters' } }],
      contextFor(ADMIN_ID, { clock: manualClock(T0 + 60_000), idPrefix: 'admin-later' }),
    );

    expect(result.ok && result.value[0]?.gameVersion).toBe('1.0.1');

    const next = buildGameState([...events, ...(result.ok ? result.value : [])], {
      gameId: GAME_ID,
    });

    expect(next?.teams.some((candidate) => candidate.name === 'Specters')).toBe(true);
  });

  it('refuses packages from non-admin identities', () => {
    const { state } = newGame();
    const result = createAdminPackage(
      state,
      [{ type: 'admin_settings_updated', payload: { pointsVisible: true } }],
      contextFor('player-1'),
    );

    expect(result).toStrictEqual({ ok: false, error: { code: 'not_admin' } });
  });
});

describe('createClaim', () => {
  it('creates a claim at the current game version', () => {
    const { state } = newGame();
    const [task] = state.tasks;
    const [team] = state.teams;
    const result = createClaim(
      state,
      { taskId: task!.id, teamId: team!.id },
      contextFor('player-1'),
    );

    expect(result.ok && result.value.gameVersion).toBe(state.version);
  });

  it('refuses to claim tasks that are already won or unknown', () => {
    const { events, state } = newGame();
    const [task] = state.tasks;
    const [team] = state.teams;
    const player = contextFor('player-1', { clock: manualClock(T0 + 1000) });
    const first = createClaim(state, { taskId: task!.id, teamId: team!.id }, player);
    const claimed = buildGameState([...events, ...(first.ok ? [first.value] : [])], {
      gameId: GAME_ID,
    });

    expect(createClaim(claimed!, { taskId: task!.id, teamId: team!.id }, player)).toStrictEqual({
      ok: false,
      error: 'already_claimed',
    });
    expect(createClaim(state, { taskId: 'nope', teamId: team!.id }, player)).toStrictEqual({
      ok: false,
      error: 'unknown_task',
    });
  });
});
