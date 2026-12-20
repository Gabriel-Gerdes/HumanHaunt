import { admitIncomingEvent, orderEvents } from '@humanhaunt/core';

import { inventoryDigest } from './protocol/inventory';

import type { EventStore, IdSet, IngestResult, Inventory } from './ports';
import type { GameEvent, GameEventOf } from '@humanhaunt/core';

type HardWriteEvent = GameEventOf<'admin_hard_write'>;

/** Whether events were created on this device or received from a peer. */
export type EventOrigin = 'local' | 'peer';

export interface MemoryEventStoreOptions {
  /** The game this node participates in; null rejects every incoming event. */
  readonly gameId: () => string | null;
  /** Durably stores newly accepted events before they become visible (e.g. SQLite). */
  readonly persist?: (events: readonly GameEvent[], origin: EventOrigin) => Promise<void>;
}

/**
 * In-memory event chain implementing the mesh EventStore port. Hard-write blocks whose events are
 * all present compact the inventory: the block ID replaces every event it covers.
 */
export class MemoryEventStore implements EventStore {
  private readonly events = new Map<string, GameEvent>();
  private cachedInventory: Inventory | null = null;
  private cachedBlocks: ReadonlyMap<string, HardWriteEvent> | null = null;

  constructor(private readonly options: MemoryEventStoreOptions) {}

  get size(): number {
    return this.events.size;
  }

  /** Loads already-persisted events without re-persisting them. */
  load(events: Iterable<GameEvent>): void {
    for (const event of events) {
      this.events.set(event.id, event);
    }
    this.invalidate();
  }

  all(): GameEvent[] {
    return [...this.events.values()];
  }

  has(id: string): boolean {
    return this.events.has(id);
  }

  /** Stores events created on this device. */
  async addLocal(events: readonly GameEvent[]): Promise<void> {
    const fresh = events.filter((event) => !this.events.has(event.id));
    await this.options.persist?.(fresh, 'local');
    this.load(fresh);
  }

  async inventory(): Promise<Inventory> {
    this.cachedInventory ??= this.computeInventory();
    return this.cachedInventory;
  }

  async findMissing(ids: IdSet): Promise<IdSet> {
    const blocks = this.completeBlocks();
    return {
      blockIds: ids.blockIds.filter((id) => !blocks.has(id)),
      eventIds: ids.eventIds.filter((id) => !this.events.has(id)),
    };
  }

  async loadForPeer(ids: IdSet): Promise<readonly GameEvent[]> {
    const blocks = this.completeBlocks();
    const wanted = new Set(ids.eventIds);
    for (const blockId of ids.blockIds) {
      const block = blocks.get(blockId);
      if (block === undefined) {
        continue;
      }

      wanted.add(block.id);
      for (const id of block.payload.eventIds) {
        wanted.add(id);
      }
    }
    const found = [...wanted].flatMap((id) => this.events.get(id) ?? []);
    return orderEvents(found);
  }

  async ingest(raw: readonly unknown[]): Promise<IngestResult> {
    const gameId = this.options.gameId();
    const accepted = new Map<string, GameEvent>();
    let rejectedCount = 0;
    for (const candidate of raw) {
      const admitted =
        gameId === null
          ? null
          : admitIncomingEvent(candidate, { gameId, adminUserIds: this.adminUserIds(gameId) });
      if (admitted?.ok === true) {
        if (!this.events.has(admitted.value.id)) {
          accepted.set(admitted.value.id, admitted.value);
        }
      } else {
        rejectedCount += 1;
      }
    }
    const events = [...accepted.values()];
    await this.options.persist?.(events, 'peer');
    this.load(events);
    return { accepted: events, rejectedCount };
  }

  private adminUserIds(gameId: string): readonly string[] | null {
    for (const event of this.events.values()) {
      if (event.type === 'admin_game_created' && event.gameId === gameId) {
        return event.payload.adminUserIds;
      }
    }
    return null;
  }

  private completeBlocks(): ReadonlyMap<string, HardWriteEvent> {
    if (this.cachedBlocks !== null) {
      return this.cachedBlocks;
    }
    const blocks = new Map<string, HardWriteEvent>();
    for (const event of orderEvents(this.events.values())) {
      const isComplete =
        event.type === 'admin_hard_write' &&
        !blocks.has(event.payload.blockId) &&
        event.payload.eventIds.every((id) => this.events.has(id));
      if (isComplete) {
        blocks.set(event.payload.blockId, event);
      }
    }
    this.cachedBlocks = blocks;
    return blocks;
  }

  private computeInventory(): Inventory {
    const blocks = this.completeBlocks();
    const covered = new Set<string>();
    for (const block of blocks.values()) {
      covered.add(block.id);
      for (const id of block.payload.eventIds) {
        covered.add(id);
      }
    }
    const ids: IdSet = {
      blockIds: [...blocks.keys()],
      eventIds: [...this.events.keys()].filter((id) => !covered.has(id)),
    };
    return { ...ids, digest: inventoryDigest(ids) };
  }

  private invalidate(): void {
    this.cachedInventory = null;
    this.cachedBlocks = null;
  }
}
