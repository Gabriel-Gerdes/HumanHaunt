import { describe, expect, it } from 'vitest';

import { decodeMessage, encodeMessage } from '../src/protocol/messages';
import { SeenSet } from '../src/seenSet';
import { decodeBase64, encodeBase64 } from '../src/wire/base64';
import { MAX_MESSAGE_BYTES, decodeFrame, encodeFrames } from '../src/wire/frames';
import { Reassembler } from '../src/wire/reassembler';
import { decodeUtf8, encodeUtf8 } from '../src/wire/utf8';

import type { MeshMessage } from '../src/protocol/messages';

const REPLACEMENT = String.fromCodePoint(0xff_fd);

function reassemble(frames: readonly Uint8Array[]): Uint8Array | null {
  const reassembler = new Reassembler();
  let result: Uint8Array | null = null;
  for (const frame of frames) {
    const decoded = decodeFrame(frame);
    if (decoded !== null) {
      result = reassembler.accept(decoded, 0) ?? result;
    }
  }
  return result;
}

describe('utf8', () => {
  it('round-trips ASCII, accents, CJK and emoji', () => {
    const text = 'Boo! Café 幽霊 👻';

    expect(decodeUtf8(encodeUtf8(text))).toBe(text);
    expect(encodeUtf8('👻')).toStrictEqual(Uint8Array.from([0xf0, 0x9f, 0x91, 0xbb]));
  });

  it('replaces malformed sequences instead of throwing', () => {
    expect(decodeUtf8(Uint8Array.from([0x41, 0xc0, 0xaf, 0x42]))).toBe(
      `A${REPLACEMENT}${REPLACEMENT}B`,
    );
    expect(decodeUtf8(Uint8Array.from([0xe2, 0x82]))).toBe(REPLACEMENT);
  });
});

describe('framing', () => {
  it('sends small messages as a single frame', () => {
    const frames = encodeFrames(Uint8Array.from([1, 2, 3]), 185, 7);

    expect(frames).toHaveLength(1);
    expect(reassemble(frames)).toStrictEqual(Uint8Array.from([1, 2, 3]));
  });

  it('fragments and reassembles large messages, tolerating out-of-order delivery', () => {
    const payload = Uint8Array.from({ length: 5000 }, (_, index) => index % 251);
    const frames = encodeFrames(payload, 185, 42);

    expect(frames.length).toBeGreaterThan(1);
    expect(frames.every((frame) => frame.length <= 185)).toBe(true);
    expect(reassemble(frames.toReversed())).toStrictEqual(payload);
  });

  it('rejects frame sizes below the minimum and oversized messages', () => {
    expect(() => encodeFrames(Uint8Array.from([1]), 10, 1)).toThrow(RangeError);
    expect(() => encodeFrames(new Uint8Array(MAX_MESSAGE_BYTES + 1), 512, 1)).toThrow(RangeError);
  });

  it('ignores frames from unknown protocol versions', () => {
    expect(decodeFrame(Uint8Array.from([99, 0, 1]))).toBeNull();
  });

  it('drops stale partial assemblies after the timeout', () => {
    const reassembler = new Reassembler({
      maxConcurrent: 4,
      timeoutMs: 100,
      maxMessageBytes: 10_000,
    });
    const [first] = encodeFrames(new Uint8Array(1000), 100, 1);
    const decoded = decodeFrame(first!);
    reassembler.accept(decoded!, 0);

    expect(reassembler.pendingCount).toBe(1);

    reassembler.prune(500);

    expect(reassembler.pendingCount).toBe(0);
  });
});

describe('messages', () => {
  it('round-trips protocol messages and rejects garbage', () => {
    const message: MeshMessage = { t: 'event_announcement', blockIds: [], eventIds: ['a1'] };

    expect(decodeMessage(encodeMessage(message))).toStrictEqual(message);
    expect(decodeMessage(encodeUtf8('{"t":"nope"}'))).toBeNull();
    expect(decodeMessage(Uint8Array.from([0xff, 0xfe]))).toBeNull();
  });
});

describe('base64', () => {
  it('round-trips every padding length and rejects garbage', () => {
    for (const length of [0, 1, 2, 3, 4, 5, 256]) {
      const bytes = Uint8Array.from({ length }, (_, index) => (index * 37) % 256);

      expect(decodeBase64(encodeBase64(bytes))).toStrictEqual(bytes);
    }

    expect(encodeBase64(encodeUtf8('Boo!'))).toBe('Qm9vIQ==');
    expect(decodeBase64('***')).toBeNull();
  });
});

describe('seen set', () => {
  it('expires entries and evicts the oldest beyond capacity', () => {
    const seen = new SeenSet(2, 100);
    seen.add('a', 0);
    seen.add('b', 0);
    seen.add('c', 0);

    expect(seen.has('a', 0)).toBe(false);
    expect(seen.has('c', 50)).toBe(true);
    expect(seen.has('c', 500)).toBe(false);
  });
});
