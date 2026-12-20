import { describe, expect, it } from 'vitest';

import { buildGameState, createGamePackage, createClaim, hashAdminPin } from '@humanhaunt/core';

import { toAdminDraft } from '@/services/adminCommands';

import type { CommandContext } from '@/services/adminCommands';
import type { EventContext, GameEvent, GameState } from '@humanhaunt/core';

const NOW = 1_784_130_000_000;

function contextFor(userId: string): EventContext {
  let counter = 0;
  return {
    gameId: 'HH2026',
    identity: { userId },
    ids: {
      next: () => {
        counter += 1;
        return `${userId}-${String(counter)}`;
      },
    },
    clock: { now: () => NOW },
  };
}

function gameWithClaim(): { readonly state: GameState; readonly events: GameEvent[] } {
  const created = createGamePackage(
    {
      name: 'Haunt',
      pointsVisible: true,
      adminPinHash: hashAdminPin('HH2026', '1234'),
      teams: [{ name: 'Ghosts', color: '#6633cc' }],
      categories: [{ name: 'Upstairs', color: '#cc6633' }],
      tasks: [{ title: 'Candle', basePoints: 10, categoryIndex: 0 }],
    },
    contextFor('admin'),
  );
  if (!created.ok) {
    throw new Error('seed failed');
  }
  const seeded = buildGameState(created.value, { gameId: 'HH2026' })!;
  const claim = createClaim(
    seeded,
    { taskId: seeded.tasks[0]!.id, teamId: seeded.teams[0]!.id },
    contextFor('player'),
  );
  if (!claim.ok) {
    throw new Error('claim failed');
  }
  const events = [...created.value, claim.value];
  return { state: buildGameState(events, { gameId: 'HH2026' })!, events };
}

function commandContext(): CommandContext {
  const { state, events } = gameWithClaim();
  return {
    state,
    ids: contextFor('cmd').ids,
    now: NOW,
    eventIds: events.map((event) => event.id),
  };
}

describe('toAdminDraft', () => {
  it('appends new tasks after the existing ones in the active phase', () => {
    const draft = toAdminDraft(
      { kind: 'add_task', title: 'Bell', basePoints: 5, categoryId: null, pointsVisible: null },
      commandContext(),
    );

    expect(draft).toStrictEqual({
      ok: true,
      value: {
        type: 'admin_task_added',
        payload: {
          title: 'Bell',
          basePoints: 5,
          categoryId: null,
          pointsVisible: null,
          taskId: 'cmd-1',
          sortOrder: 1,
          phaseId: null,
        },
      },
    });
  });

  it('resets the winning claim of a task', () => {
    const context = commandContext();
    const task = context.state.tasks[0]!;
    const draft = toAdminDraft(
      { kind: 'reset_claim', taskId: task.id, reason: 'No photo' },
      context,
    );

    expect(draft).toMatchObject({
      ok: true,
      value: { payload: { claimEventId: task.winner?.claimEventId, reason: 'No photo' } },
    });
  });

  it('refuses to reset an unclaimed task', () => {
    expect(
      toAdminDraft({ kind: 'reset_claim', taskId: 'nope', reason: 'x' }, commandContext()),
    ).toStrictEqual({ ok: false, error: 'That task has no claim to reset.' });
  });

  it('ends the game with a collection window in minutes', () => {
    expect(
      toAdminDraft({ kind: 'end_game', collectionMinutes: 10 }, commandContext()),
    ).toStrictEqual({
      ok: true,
      value: {
        type: 'admin_game_ended',
        payload: { endedAt: NOW, collectionEndsAt: NOW + 600_000 },
      },
    });
  });

  it('seals every held event in a hard write', () => {
    const context = commandContext();
    const draft = toAdminDraft({ kind: 'hard_write' }, context);

    expect(draft).toMatchObject({
      ok: true,
      value: { type: 'admin_hard_write', payload: { eventIds: context.eventIds } },
    });
  });
});
