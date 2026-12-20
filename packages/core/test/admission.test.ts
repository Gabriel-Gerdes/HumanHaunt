import { describe, expect, it } from 'vitest';

import { admitIncomingEvent, parseGameEvent } from '../src/events/admission';
import { computeEventHash } from '../src/events/hash';

import { ADMIN_ID, GAME_ID, claim, makeEvent } from './fixtures';

const context = { gameId: GAME_ID, adminUserIds: [ADMIN_ID] };

describe('event admission', () => {
  it('accepts a well-formed event with a matching hash', () => {
    const event = claim('claim-1', { teamId: 'team-1', claimedAt: 5 });
    const hashed = { ...event, hash: computeEventHash(event) };

    expect(admitIncomingEvent(hashed, context)).toStrictEqual({ ok: true, value: hashed });
  });

  it('rejects malformed input from peers', () => {
    const result = parseGameEvent({ id: 'x', type: 'claim_created' });

    expect(result.ok).toBe(false);
  });

  it('rejects unknown fields so payloads cannot smuggle data', () => {
    const event = claim('claim-1', { teamId: 'team-1', claimedAt: 5 });

    expect(parseGameEvent({ ...event, extra: true }).ok).toBe(false);
  });

  it('detects tampering when a hash is present', () => {
    const event = claim('claim-1', { teamId: 'team-1', claimedAt: 5 });
    const tampered = {
      ...event,
      hash: computeEventHash(event),
      payload: { ...event.payload, teamId: 'team-2' },
    };

    expect(parseGameEvent(tampered)).toStrictEqual({ ok: false, error: { code: 'hash_mismatch' } });
  });

  it('rejects events for another game', () => {
    const event = makeEvent(
      { type: 'admin_settings_updated', payload: { pointsVisible: false } },
      { id: 'other', createdAt: 1, gameId: 'OTHER1' },
    );

    expect(admitIncomingEvent(event, context)).toStrictEqual({
      ok: false,
      error: { code: 'wrong_game', gameId: 'OTHER1' },
    });
  });

  it('rejects admin events from non-admins once the allowlist is known', () => {
    const event = makeEvent(
      { type: 'admin_settings_updated', payload: { pointsVisible: false } },
      { id: 'sneaky', createdAt: 1, userId: 'player-7' },
    );

    expect(admitIncomingEvent(event, context).ok).toBe(false);
    expect(admitIncomingEvent(event, { ...context, adminUserIds: null }).ok).toBe(true);
  });

  it('rejects unsupported game majors', () => {
    const event = makeEvent(
      { type: 'admin_settings_updated', payload: { pointsVisible: false } },
      { id: 'future', createdAt: 1, gameVersion: '2.0.0' },
    );

    expect(admitIncomingEvent(event, context)).toStrictEqual({
      ok: false,
      error: { code: 'unsupported_version', gameVersion: '2.0.0' },
    });
  });
});
