import { z } from 'zod';

import type { IdFactory, RandomBytes } from './ports';

const ID_BYTES = 16;
const JOIN_CODE_LENGTH = 6;
/** Unambiguous uppercase alphabet (no 0/O, 1/I/L, U). */
const JOIN_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
/** Largest multiple of the alphabet size below 256, used for unbiased rejection sampling. */
const JOIN_CODE_BYTE_LIMIT = 256 - (256 % JOIN_CODE_ALPHABET.length);

export const ID_PATTERN = /^[\w-]{1,64}$/u;

export const IdSchema = z.string().regex(ID_PATTERN, 'Invalid identifier');

export function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

/** Creates an IdFactory yielding 128-bit random hex identifiers. */
export function createIdFactory(randomBytes: RandomBytes): IdFactory {
  return { next: () => bytesToHex(randomBytes(ID_BYTES)) };
}

/** A short, human-friendly game code used as the game ID and for joining over the mesh. */
export function createJoinCode(randomBytes: RandomBytes): string {
  let code = '';
  while (code.length < JOIN_CODE_LENGTH) {
    const bytes = randomBytes(JOIN_CODE_LENGTH * 2);
    for (const byte of bytes) {
      if (byte < JOIN_CODE_BYTE_LIMIT && code.length < JOIN_CODE_LENGTH) {
        code += JOIN_CODE_ALPHABET.charAt(byte % JOIN_CODE_ALPHABET.length);
      }
    }
  }
  return code;
}

export function normalizeJoinCode(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replaceAll(/[^A-Z\d]/gu, '');
}
