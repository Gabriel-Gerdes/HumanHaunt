import { hashAdminPin } from '../src/admin/pin';
import { GameEventSchema } from '../src/events/schemas';

import type { EventContext, EventDraft } from '../src/events/factory';
import type { GameEvent } from '../src/events/schemas';
import type { Clock, IdFactory } from '../src/ports';

export const GAME_ID = 'HH2026';
export const ADMIN_ID = 'central-command';
export const ADMIN_PIN = '4321';

export function sequentialIds(prefix = 'id'): IdFactory {
  let counter = 0;
  return {
    next: () => {
      counter += 1;
      return `${prefix}-${String(counter).padStart(4, '0')}`;
    },
  };
}

export function manualClock(start = 1_784_130_000_000): Clock & { advance: (ms: number) => void } {
  let now = start;
  return {
    now: () => now,
    advance: (ms) => {
      now += ms;
    },
  };
}

/** Pass a distinct `idPrefix` when one user creates events from several contexts. */
export function contextFor(
  userId: string,
  options: { readonly clock?: Clock; readonly idPrefix?: string } = {},
): EventContext {
  return {
    gameId: GAME_ID,
    identity: { userId },
    ids: sequentialIds(options.idPrefix ?? userId),
    clock: options.clock ?? manualClock(),
  };
}

interface EnvelopeOverrides {
  readonly id: string;
  readonly createdAt: number;
  readonly userId?: string;
  readonly gameVersion?: string;
  readonly gameId?: string;
}

/** Builds a validated event with explicit envelope fields, like the design-doc examples. */
export function makeEvent(draft: EventDraft, overrides: EnvelopeOverrides): GameEvent {
  return GameEventSchema.parse({
    gameId: GAME_ID,
    gameVersion: '1.0.0',
    userId: ADMIN_ID,
    ...overrides,
    type: draft.type,
    payload: draft.payload,
  });
}

export const T0 = 1_784_130_000_000;

/** Game created, two teams, one task ("Photo Booth", 10 points). */
export function baseGame(): GameEvent[] {
  return [
    makeEvent(
      {
        type: 'admin_game_created',
        payload: {
          name: 'Human Haunt',
          pointsVisible: true,
          adminUserIds: [ADMIN_ID],
          adminPinHash: hashAdminPin(GAME_ID, ADMIN_PIN),
        },
      },
      { id: 'admin-game', createdAt: T0 },
    ),
    makeEvent(
      {
        type: 'admin_team_added',
        payload: { teamId: 'team-1', name: 'Team 1', color: '#111111', sortOrder: 1 },
      },
      { id: 'admin-team-1', createdAt: T0 + 1 },
    ),
    makeEvent(
      {
        type: 'admin_team_added',
        payload: { teamId: 'team-2', name: 'Team 2', color: '#222222', sortOrder: 2 },
      },
      { id: 'admin-team-2', createdAt: T0 + 2 },
    ),
    makeEvent(
      {
        type: 'admin_task_added',
        payload: {
          taskId: 'task-photo-booth',
          title: 'Photo Booth',
          basePoints: 10,
          sortOrder: 1,
          categoryId: null,
          phaseId: null,
          pointsVisible: null,
        },
      },
      { id: 'admin-task-photo', createdAt: T0 + 3 },
    ),
  ];
}

export function claim(
  id: string,
  options: { readonly teamId: string; readonly claimedAt: number; readonly taskId?: string },
): GameEvent {
  return makeEvent(
    {
      type: 'claim_created',
      payload: {
        taskId: options.taskId ?? 'task-photo-booth',
        teamId: options.teamId,
        claimedAt: options.claimedAt,
      },
    },
    { id, createdAt: options.claimedAt, userId: `user-${id}` },
  );
}
