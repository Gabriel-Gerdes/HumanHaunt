import { sha256Hex } from '../events/hash';

import type { GameState } from '../state/types';

export const MIN_ADMIN_PIN_LENGTH = 4;

/**
 * Deterrence only, not security: the hash travels to every device in the game-created event
 * and a short PIN is trivially brute-forced. Cryptographic admin identity is out of scope for v1.
 */
export function hashAdminPin(gameId: string, pin: string): string {
  return sha256Hex(`humanhaunt-admin:${gameId}:${pin}`);
}

export function isValidAdminPinFormat(pin: string): boolean {
  return pin.length >= MIN_ADMIN_PIN_LENGTH && /^\d+$/u.test(pin);
}

export function isCorrectAdminPin(state: GameState, pin: string): boolean {
  return hashAdminPin(state.gameId, pin) === state.adminPinHash;
}
