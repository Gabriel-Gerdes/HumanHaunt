import { fail, ok } from '../result';

import { computeEventHash } from './hash';
import { GameEventSchema, isClaimEvent } from './schemas';

import type { Clock, IdFactory, LocalIdentity } from '../ports';
import type { Result } from '../result';
import type { GameState } from '../state/types';
import type { ClaimEvent, GameEvent, GameEventType, PayloadOf } from './schemas';

/** Everything needed to stamp a new event created on this device. */
export interface EventContext {
  readonly gameId: string;
  readonly identity: LocalIdentity;
  readonly ids: IdFactory;
  readonly clock: Clock;
}

export type EventDraft = {
  readonly [TType in GameEventType]: { readonly type: TType; readonly payload: PayloadOf<TType> };
}[GameEventType];

export interface StampOptions {
  readonly gameVersion: string;
  readonly createdAt: number;
}

/** Builds, hashes and validates a new event envelope. */
export function stampEvent(
  draft: EventDraft,
  context: EventContext,
  options: StampOptions,
): Result<GameEvent, string> {
  const body = {
    id: context.ids.next(),
    type: draft.type,
    gameId: context.gameId,
    gameVersion: options.gameVersion,
    createdAt: options.createdAt,
    userId: context.identity.userId,
    payload: draft.payload,
  };
  const parsed = GameEventSchema.safeParse(body);
  return parsed.success
    ? ok({ ...parsed.data, hash: computeEventHash(parsed.data) })
    : fail(parsed.error.message);
}

export type ClaimError =
  | 'requires_app_update'
  | 'game_ended'
  | 'unknown_task'
  | 'already_claimed'
  | 'unknown_team'
  | 'invalid_event';

export interface ClaimRequest {
  readonly taskId: string;
  readonly teamId: string;
}

function claimPrecondition(
  state: GameState,
  request: ClaimRequest,
  now: number,
): ClaimError | null {
  if (state.requiresAppUpdate) {
    return 'requires_app_update';
  }
  if (state.ended !== null && now > state.ended.endedAt) {
    return 'game_ended';
  }
  const task = state.tasks.find((candidate) => candidate.id === request.taskId);
  if (task === undefined) {
    return 'unknown_task';
  }
  if (task.winner !== null) {
    return 'already_claimed';
  }
  return state.teams.some((team) => team.id === request.teamId) ? null : 'unknown_team';
}

/** Creates a local claim against the game version currently visible on this device. */
export function createClaim(
  state: GameState,
  request: ClaimRequest,
  context: EventContext,
): Result<ClaimEvent, ClaimError> {
  const now = context.clock.now();
  const failure = claimPrecondition(state, request, now);
  if (failure !== null) {
    return fail(failure);
  }
  const stamped = stampEvent(
    { type: 'claim_created', payload: { ...request, claimedAt: now } },
    context,
    { gameVersion: state.version, createdAt: now },
  );
  return stamped.ok && isClaimEvent(stamped.value) ? ok(stamped.value) : fail('invalid_event');
}
