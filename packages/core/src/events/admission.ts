import { fail, ok } from '../result';
import { isSupportedGameVersion } from '../version';

import { hasValidHash } from './hash';
import { GameEventSchema, isAdminEvent } from './schemas';

import type { Result } from '../result';
import type { GameEvent } from './schemas';

export type AdmissionError =
  | { readonly code: 'malformed'; readonly detail: string }
  | { readonly code: 'hash_mismatch' }
  | { readonly code: 'wrong_game'; readonly gameId: string }
  | { readonly code: 'unsupported_version'; readonly gameVersion: string }
  | { readonly code: 'unauthorized_admin'; readonly userId: string };

export interface AdmissionContext {
  /** The game this node participates in. */
  readonly gameId: string;
  /** Admin allowlist from the game-created event, or null while it is still unknown. */
  readonly adminUserIds: readonly string[] | null;
  readonly supportedMajor?: number;
}

/** Parses untrusted input (e.g. from a peer) into a structurally valid event. */
export function parseGameEvent(raw: unknown): Result<GameEvent, AdmissionError> {
  const parsed = GameEventSchema.safeParse(raw);
  if (!parsed.success) {
    return fail({ code: 'malformed', detail: parsed.error.message });
  }
  return hasValidHash(parsed.data) ? ok(parsed.data) : fail({ code: 'hash_mismatch' });
}

/**
 * Decides whether an event may be stored and relayed. Domain references (does the task exist?)
 * are not checked here: the referenced entity may simply not have synced yet. The state builder
 * applies those rules on every replay.
 */
export function checkAdmission(
  event: GameEvent,
  context: AdmissionContext,
): Result<GameEvent, AdmissionError> {
  if (event.gameId !== context.gameId) {
    return fail({ code: 'wrong_game', gameId: event.gameId });
  }
  if (!isSupportedGameVersion(event.gameVersion, context.supportedMajor)) {
    return fail({ code: 'unsupported_version', gameVersion: event.gameVersion });
  }
  const isGuardedAdminEvent = isAdminEvent(event) && event.type !== 'admin_game_created';
  const isAuthorized =
    !isGuardedAdminEvent ||
    context.adminUserIds === null ||
    context.adminUserIds.includes(event.userId);
  return isAuthorized ? ok(event) : fail({ code: 'unauthorized_admin', userId: event.userId });
}

/** Parse + admission in one step, for events arriving from the mesh. */
export function admitIncomingEvent(
  raw: unknown,
  context: AdmissionContext,
): Result<GameEvent, AdmissionError> {
  const parsed = parseGameEvent(raw);
  return parsed.ok ? checkAdmission(parsed.value, context) : parsed;
}
