import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';

import { compareIds } from '../compare';
import { bytesToHex } from '../ids';

import type { GameEvent } from './schemas';

interface JsonObject {
  readonly [key: string]: JsonValue | undefined;
}
type JsonValue = string | number | boolean | null | readonly JsonValue[] | JsonObject;

function isJsonArray(value: JsonValue): value is readonly JsonValue[] {
  return Array.isArray(value);
}

function isJsonObject(value: JsonValue): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** JSON with object keys sorted recursively, so equal values always serialize identically. */
export function canonicalJson(value: JsonValue): string {
  if (isJsonArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  if (isJsonObject(value)) {
    const entries: string[] = [];
    for (const key of Object.keys(value).toSorted(compareIds)) {
      const item = value[key];
      if (item !== undefined) {
        entries.push(`${JSON.stringify(key)}:${canonicalJson(item)}`);
      }
    }
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

export function sha256Hex(text: string): string {
  return bytesToHex(sha256(utf8ToBytes(text)));
}

/** Hash of the event body (everything except the hash field itself). */
export function computeEventHash(event: GameEvent): string {
  const { hash: _ignored, ...body } = event;
  return sha256Hex(canonicalJson(body));
}

export function hasValidHash(event: GameEvent): boolean {
  return event.hash === undefined || event.hash === computeEventHash(event);
}
