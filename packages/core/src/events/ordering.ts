import { compareIds, compareInOrder } from '../compare';

import type { ClaimEvent, GameEvent } from './schemas';

/** Deterministic replay order: sender timestamp, then event ID. */
export function compareEvents(a: GameEvent, b: GameEvent): number {
  return compareInOrder(a.createdAt - b.createdAt, compareIds(a.id, b.id));
}

/** Lockout order: earliest claim time wins, event ID breaks ties. */
export function compareClaims(a: ClaimEvent, b: ClaimEvent): number {
  return compareInOrder(a.payload.claimedAt - b.payload.claimedAt, compareIds(a.id, b.id));
}

/** Returns a new array with duplicates (by ID) removed and events in replay order. */
export function orderEvents(events: Iterable<GameEvent>): GameEvent[] {
  const unique = new Map<string, GameEvent>();
  for (const event of events) {
    if (!unique.has(event.id)) {
      unique.set(event.id, event);
    }
  }
  return [...unique.values()].toSorted(compareEvents);
}
