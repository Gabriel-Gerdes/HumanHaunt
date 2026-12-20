import type { IdSet, JitterSource, MeshConfig, Scheduler } from '../ports';

export interface RelayBatch {
  readonly ids: IdSet;
  /** Link the IDs arrived on, or null for locally created events. Never echoed back there. */
  readonly sourceLinkId: string | null;
}

const PERIODIC_JITTER_FRACTION = 0.25;

/** Spreads periodic work by ±25% so neighbouring nodes do not tick in lockstep. */
export function jittered(intervalMs: number, unit: number): number {
  return intervalMs * (1 - PERIODIC_JITTER_FRACTION + unit * 2 * PERIODIC_JITTER_FRACTION);
}

/**
 * The IDs worth announcing on one link: never back to the link they arrived on (split horizon)
 * and never ones the peer is already known to have.
 */
export function idsToRelay(
  batches: readonly RelayBatch[],
  linkId: string,
  isKnownByPeer: (id: string) => boolean,
): IdSet {
  const pick = (select: (ids: IdSet) => readonly string[]): string[] =>
    batches.flatMap((batch) =>
      batch.sourceLinkId === linkId ? [] : select(batch.ids).filter((id) => !isKnownByPeer(id)),
    );
  return { blockIds: pick((ids) => ids.blockIds), eventIds: pick((ids) => ids.eventIds) };
}

interface RelayDependencies {
  readonly scheduler: Scheduler;
  readonly jitter: JitterSource;
  readonly config: MeshConfig;
  readonly flush: (batches: readonly RelayBatch[]) => void;
}

/**
 * Collects newly imported IDs and announces them after a random delay, so several arrivals are
 * batched into one announcement and neighbours relaying the same IDs can suppress duplicates.
 */
export class RelayQueue {
  private batches: RelayBatch[] = [];
  private cancelFlush: (() => void) | null = null;

  constructor(private readonly dependencies: RelayDependencies) {}

  enqueue(batch: RelayBatch): void {
    if (batch.ids.blockIds.length === 0 && batch.ids.eventIds.length === 0) {
      return;
    }
    this.batches.push(batch);
    if (this.cancelFlush !== null) {
      return;
    }
    const { relayJitterMinMs, relayJitterMaxMs } = this.dependencies.config;
    const delay =
      relayJitterMinMs + this.dependencies.jitter() * (relayJitterMaxMs - relayJitterMinMs);
    this.cancelFlush = this.dependencies.scheduler.schedule(() => {
      this.cancelFlush = null;
      const ready = this.batches;
      this.batches = [];
      this.dependencies.flush(ready);
    }, delay);
  }

  clear(): void {
    this.cancelFlush?.();
    this.cancelFlush = null;
    this.batches = [];
  }
}
