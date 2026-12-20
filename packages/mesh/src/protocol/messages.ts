import { z } from 'zod';

import { IdSchema } from '@humanhaunt/core';

import { decodeUtf8, encodeUtf8 } from '../wire/utf8';

export const PROTOCOL_VERSION = 1;

/** Upper bound on IDs in one message; larger lists are chunked. */
export const MAX_IDS_PER_MESSAGE = 200;
/** Upper bound on full event bodies in one `events` message. */
export const MAX_EVENTS_PER_MESSAGE = 20;

const IdListSchema = z.array(IdSchema).max(MAX_IDS_PER_MESSAGE);
const DigestSchema = z.string().regex(/^[\da-f]{64}$/u);

export const HelloSchema = z.strictObject({
  t: z.literal('hello'),
  protocolVersion: z.number().int().positive(),
  nodeId: IdSchema,
  displayName: z.string().max(60),
  gameId: IdSchema.nullable(),
  gameName: z.string().max(60).nullable(),
  digest: DigestSchema,
});

/** One page of a node's inventory: hard-write block IDs plus event IDs not covered by a block. */
export const InventorySchema = z.strictObject({
  t: z.literal('inventory'),
  blockIds: IdListSchema,
  eventIds: IdListSchema,
  isFinal: z.boolean(),
});

export const RequestEventsSchema = z.strictObject({
  t: z.literal('request_events'),
  blockIds: IdListSchema,
  eventIds: IdListSchema,
});

/** Event bodies stay `unknown` here: core admission validates them before storage. */
export const EventsSchema = z.strictObject({
  t: z.literal('events'),
  events: z.array(z.unknown()).max(MAX_EVENTS_PER_MESSAGE),
});

export const AnnouncementSchema = z.strictObject({
  t: z.literal('event_announcement'),
  blockIds: IdListSchema,
  eventIds: IdListSchema,
});

/** Periodic cheap check (bitchat-style gossip): peers compare digests before exchanging lists. */
export const SyncCheckSchema = z.strictObject({
  t: z.literal('sync_check'),
  digest: DigestSchema,
});

export const ErrorSchema = z.strictObject({
  t: z.literal('error'),
  code: z.enum(['protocol_version', 'wrong_game', 'malformed']),
  detail: z.string().max(200),
});

export const MeshMessageSchema = z.discriminatedUnion('t', [
  HelloSchema,
  InventorySchema,
  RequestEventsSchema,
  EventsSchema,
  AnnouncementSchema,
  SyncCheckSchema,
  ErrorSchema,
]);

export type MeshMessage = z.infer<typeof MeshMessageSchema>;
export type MeshMessageType = MeshMessage['t'];
export type MeshMessageOf<TType extends MeshMessageType> = Extract<MeshMessage, { t: TType }>;
export type Hello = MeshMessageOf<'hello'>;

export function encodeMessage(message: MeshMessage): Uint8Array {
  return encodeUtf8(JSON.stringify(message));
}

/** Returns null for anything that is not a well-formed protocol message. */
export function decodeMessage(bytes: Uint8Array): MeshMessage | null {
  let json: unknown;
  try {
    json = JSON.parse(decodeUtf8(bytes));
  } catch {
    return null;
  }
  const parsed = MeshMessageSchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    chunks.push(items.slice(start, start + size));
  }
  return chunks;
}
