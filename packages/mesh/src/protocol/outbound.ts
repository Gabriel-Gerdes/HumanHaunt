import { MAX_EVENTS_PER_MESSAGE, MAX_IDS_PER_MESSAGE, chunk } from './messages';

import type { IdSet } from '../ports';
import type { MeshMessageOf } from './messages';
import type { GameEvent } from '@humanhaunt/core';

function pagesOf(ids: IdSet): { readonly blockIds: string[]; readonly eventIds: string[] }[] {
  const blockPages = chunk(ids.blockIds, MAX_IDS_PER_MESSAGE);
  const eventPages = chunk(ids.eventIds, MAX_IDS_PER_MESSAGE);
  const count = Math.max(blockPages.length, eventPages.length);
  const pages = [];
  for (let index = 0; index < count; index += 1) {
    pages.push({ blockIds: blockPages[index] ?? [], eventIds: eventPages[index] ?? [] });
  }
  return pages;
}

/** Inventory split into pages; always at least one page so the final flag is delivered. */
export function inventoryMessages(ids: IdSet): MeshMessageOf<'inventory'>[] {
  const pages = pagesOf(ids);
  if (pages.length === 0) {
    return [{ t: 'inventory', blockIds: [], eventIds: [], isFinal: true }];
  }
  return pages.map((page, index) => ({
    t: 'inventory',
    ...page,
    isFinal: index === pages.length - 1,
  }));
}

export function requestMessages(ids: IdSet): MeshMessageOf<'request_events'>[] {
  return pagesOf(ids).map((page) => ({ t: 'request_events', ...page }));
}

export function announcementMessages(ids: IdSet): MeshMessageOf<'event_announcement'>[] {
  return pagesOf(ids).map((page) => ({ t: 'event_announcement', ...page }));
}

export function eventsMessages(events: readonly GameEvent[]): MeshMessageOf<'events'>[] {
  return chunk(events, MAX_EVENTS_PER_MESSAGE).map((page) => ({ t: 'events', events: page }));
}

export function isEmpty(ids: IdSet): boolean {
  return ids.blockIds.length === 0 && ids.eventIds.length === 0;
}
