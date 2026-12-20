import { MAX_MESSAGE_BYTES } from './frames';

import type { DecodedFrame } from './frames';

export interface ReassemblerLimits {
  readonly maxConcurrent: number;
  readonly timeoutMs: number;
  readonly maxMessageBytes: number;
}

/** bitchat's limits: 128 concurrent assemblies, 30 s timeout, 1 MiB cap. */
export const DEFAULT_REASSEMBLER_LIMITS: ReassemblerLimits = {
  maxConcurrent: 128,
  timeoutMs: 30_000,
  maxMessageBytes: MAX_MESSAGE_BYTES,
};

interface Assembly {
  readonly total: number;
  readonly chunks: Map<number, Uint8Array>;
  readonly startedAt: number;
  bytes: number;
}

function concatenate(
  chunks: ReadonlyMap<number, Uint8Array>,
  total: number,
  bytes: number,
): Uint8Array {
  const message = new Uint8Array(bytes);
  let offset = 0;
  for (let index = 0; index < total; index += 1) {
    const chunk = chunks.get(index) ?? new Uint8Array(0);
    message.set(chunk, offset);
    offset += chunk.length;
  }
  return message;
}

/** Reassembles fragmented messages received on a single link. */
export class Reassembler {
  private readonly assemblies = new Map<number, Assembly>();

  constructor(private readonly limits: ReassemblerLimits = DEFAULT_REASSEMBLER_LIMITS) {}

  get pendingCount(): number {
    return this.assemblies.size;
  }

  /** Returns the complete message once its last fragment arrives, otherwise null. */
  accept(frame: DecodedFrame, now: number): Uint8Array | null {
    if (frame.kind === 'whole') {
      return frame.payload;
    }
    this.prune(now);
    const assembly = this.assemblyFor(frame, now);
    if (assembly === null || assembly.chunks.has(frame.index)) {
      return null;
    }
    assembly.chunks.set(frame.index, frame.chunk);
    assembly.bytes += frame.chunk.length;
    if (assembly.bytes > this.limits.maxMessageBytes) {
      this.assemblies.delete(frame.messageId);
      return null;
    }
    if (assembly.chunks.size < assembly.total) {
      return null;
    }
    this.assemblies.delete(frame.messageId);
    return concatenate(assembly.chunks, assembly.total, assembly.bytes);
  }

  /** Drops assemblies that have not completed within the timeout. */
  prune(now: number): void {
    for (const [messageId, assembly] of this.assemblies) {
      if (now - assembly.startedAt > this.limits.timeoutMs) {
        this.assemblies.delete(messageId);
      }
    }
  }

  private assemblyFor(
    frame: Extract<DecodedFrame, { kind: 'fragment' }>,
    now: number,
  ): Assembly | null {
    const existing = this.assemblies.get(frame.messageId);
    if (existing !== undefined) {
      return existing.total === frame.total ? existing : null;
    }
    if (this.assemblies.size >= this.limits.maxConcurrent) {
      const oldest = this.assemblies.keys().next();
      if (oldest.done !== true) {
        this.assemblies.delete(oldest.value);
      }
    }
    const created: Assembly = { total: frame.total, chunks: new Map(), startedAt: now, bytes: 0 };
    this.assemblies.set(frame.messageId, created);
    return created;
  }
}
