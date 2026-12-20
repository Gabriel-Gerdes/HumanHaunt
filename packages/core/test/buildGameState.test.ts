import { describe, expect, it } from 'vitest';

import { buildGameState } from '../src/state/buildGameState';

import { GAME_ID, T0, baseGame, claim, makeEvent } from './fixtures';

import type { GameEvent } from '../src/events/schemas';
import type { GameState } from '../src/state/types';

function build(events: readonly GameEvent[]): GameState {
  const state = buildGameState(events, { gameId: GAME_ID });
  if (state === null) {
    throw new Error('expected a game state');
  }
  return state;
}

function photoBooth(state: GameState): GameState['tasks'][number] {
  const task = state.tasks.find((candidate) => candidate.id === 'task-photo-booth');
  if (task === undefined) {
    throw new Error('photo booth task missing');
  }
  return task;
}

const reset = makeEvent(
  {
    type: 'admin_claim_reset',
    payload: { taskId: 'task-photo-booth', claimEventId: 'claim-100', reason: 'false claim' },
  },
  { id: 'admin-002', createdAt: T0 + 2_400_000, gameVersion: '1.0.1' },
);

describe('buildGameState', () => {
  it('returns null until the game-created event is known', () => {
    expect(
      buildGameState([claim('c', { teamId: 'team-1', claimedAt: T0 })], { gameId: GAME_ID }),
    ).toBeNull();
  });

  it('resolves the design-doc example chain: earliest claim wins, then reset promotes the next', () => {
    const claims = [
      claim('claim-100', { teamId: 'team-1', claimedAt: T0 + 1_200_000 }),
      claim('claim-200', { teamId: 'team-2', claimedAt: T0 + 1_320_000 }),
    ];

    const before = build([...baseGame(), ...claims]);

    expect(photoBooth(before).winner?.claimEventId).toBe('claim-100');
    expect(photoBooth(before).claimEventIds).toStrictEqual(['claim-100', 'claim-200']);

    const after = build([...baseGame(), ...claims, reset]);

    expect(photoBooth(after).winner?.teamId).toBe('team-2');
    expect(after.resetClaimEventIds).toStrictEqual(['claim-100']);
    expect(after.version).toBe('1.0.1');
  });

  it('converges to the same state regardless of arrival order or duplicates', () => {
    const events = [
      ...baseGame(),
      claim('claim-b', { teamId: 'team-2', claimedAt: T0 + 50 }),
      claim('claim-a', { teamId: 'team-1', claimedAt: T0 + 50 }),
    ];
    const reversed = [...events].toReversed();

    expect(build([...reversed, ...events])).toStrictEqual(build(events));
    expect(photoBooth(build(events)).winner?.claimEventId).toBe('claim-a');
  });

  it('keeps a claim whose clock ran behind the task creation (final-entity validation)', () => {
    const early = claim('claim-skewed', { teamId: 'team-1', claimedAt: T0 - 60_000 });
    const state = build([...baseGame(), early]);

    expect(photoBooth(state).winner?.claimEventId).toBe('claim-skewed');
  });

  it('holds claims for not-yet-synced tasks as rejections until the task arrives', () => {
    const orphan = claim('claim-x', { teamId: 'team-1', claimedAt: T0 + 10, taskId: 'task-later' });
    const state = build([...baseGame(), orphan]);

    expect(state.rejections).toContainEqual({ eventId: 'claim-x', reason: 'unknown_task' });
  });

  it('ignores claims after game end and claims on deleted tasks', () => {
    const ended = makeEvent(
      { type: 'admin_game_ended', payload: { endedAt: T0 + 100, collectionEndsAt: T0 + 200 } },
      { id: 'admin-end', createdAt: T0 + 100, gameVersion: '1.1.0' },
    );
    const late = claim('claim-late', { teamId: 'team-1', claimedAt: T0 + 150 });
    const afterEnd = build([...baseGame(), ended, late]);

    expect(photoBooth(afterEnd).winner).toBeNull();

    const deleted = makeEvent(
      { type: 'admin_task_deleted', payload: { taskId: 'task-photo-booth' } },
      { id: 'admin-del', createdAt: T0 + 300, gameVersion: '1.1.0' },
    );
    const state = build([
      ...baseGame(),
      claim('c1', { teamId: 'team-1', claimedAt: T0 + 10 }),
      deleted,
    ]);

    expect(state.tasks).toHaveLength(0);
    expect(state.teams[0]?.score).toBe(0);
  });

  it('rejects admin events from non-admins and version regressions', () => {
    const rogue = makeEvent(
      { type: 'admin_team_renamed', payload: { teamId: 'team-1', name: 'Hacked' } },
      { id: 'rogue', createdAt: T0 + 10, userId: 'player' },
    );
    const bump = makeEvent(
      { type: 'admin_team_renamed', payload: { teamId: 'team-1', name: 'Ghosts' } },
      { id: 'bump', createdAt: T0 + 20, gameVersion: '1.0.5' },
    );
    const stale = makeEvent(
      { type: 'admin_team_renamed', payload: { teamId: 'team-1', name: 'Stale' } },
      { id: 'stale', createdAt: T0 + 30, gameVersion: '1.0.4' },
    );
    const state = build([...baseGame(), rogue, bump, stale]);

    expect(state.teams.find((team) => team.id === 'team-1')?.name).toBe('Ghosts');
    expect(state.rejections).toStrictEqual([
      { eventId: 'rogue', reason: 'unauthorized_admin' },
      { eventId: 'stale', reason: 'version_regression' },
    ]);
  });
});

describe('phases and scoring', () => {
  const phase2 = makeEvent(
    {
      type: 'admin_phase_started',
      payload: {
        phaseId: 'phase-2',
        name: 'Phase 2',
        boostUnclaimedBy: 5,
        boostUnclaimedByPercent: 50,
      },
    },
    { id: 'admin-phase-2', createdAt: T0 + 1000, gameVersion: '1.1.0' },
  );

  it('boosts tasks left unclaimed when a phase starts (fixed + percent of base)', () => {
    const state = build([...baseGame(), phase2]);

    expect(photoBooth(state).currentPoints).toBe(10 + 5 + 5);
    expect(state.activePhaseId).toBe('phase-2');
  });

  it('does not boost tasks claimed before the phase started', () => {
    const state = build([
      ...baseGame(),
      claim('c1', { teamId: 'team-1', claimedAt: T0 + 500 }),
      phase2,
    ]);

    expect(photoBooth(state).currentPoints).toBe(10);
    expect(state.teams[0]).toMatchObject({ id: 'team-1', score: 10, rank: 1 });
  });

  it('awards the boosted value when the claim happens after the phase start', () => {
    const state = build([
      ...baseGame(),
      phase2,
      claim('c1', { teamId: 'team-2', claimedAt: T0 + 2000 }),
    ]);

    expect(state.teams[0]).toMatchObject({ id: 'team-2', score: 20, rank: 1, claimedTaskCount: 1 });
  });

  it('shares ranks between tied teams', () => {
    const state = build(baseGame());

    expect(state.teams.map((team) => team.rank)).toStrictEqual([1, 1]);
  });
});
