import { buildGameState, isAdminEvent } from '@humanhaunt/core';
import { EMPTY_INVENTORY_DIGEST, MemoryEventStore } from '@humanhaunt/mesh';

import type { Clock, GameEvent, GameState } from '@humanhaunt/core';
import type { EventOrigin, EventStore, IdSet, IngestResult, Inventory } from '@humanhaunt/mesh';
import type { EventRepository } from '@humanhaunt/storage';

const NO_IDS: IdSet = { blockIds: [], eventIds: [] };
const EMPTY_INVENTORY: Inventory = { ...NO_IDS, digest: EMPTY_INVENTORY_DIGEST };

export interface ActiveGameDependencies {
  readonly events: EventRepository;
  readonly clock: Clock;
  /** Called whenever the derived state or pending set changes. */
  readonly onChange: () => void;
}

interface OpenGame {
  readonly gameId: string;
  readonly store: MemoryEventStore;
  state: GameState | null;
}

/**
 * The event chain of the game this device participates in. Implements the mesh EventStore port
 * so the MeshNode keeps working across game switches, and keeps the derived state current.
 */
export class ActiveGame implements EventStore {
  private current: OpenGame | null = null;
  private readonly pending = new Set<string>();

  constructor(private readonly dependencies: ActiveGameDependencies) {}

  get gameId(): string | null {
    return this.current?.gameId ?? null;
  }

  get state(): GameState | null {
    return this.current?.state ?? null;
  }

  get pendingEventIds(): ReadonlySet<string> {
    return new Set(this.pending);
  }

  allEventIds(): string[] {
    return this.current?.store.all().map((event) => event.id) ?? [];
  }

  /** Switches to a game (or none), loading its persisted chain. */
  async open(gameId: string | null): Promise<void> {
    this.pending.clear();
    if (gameId === null) {
      this.current = null;
      this.dependencies.onChange();
      return;
    }
    const store = new MemoryEventStore({
      gameId: () => gameId,
      persist: async (events, origin) => this.persist(events, origin),
    });
    store.load(await this.dependencies.events.loadGame(gameId));
    const localIds = await this.dependencies.events.localEventIds(gameId);
    for (const id of localIds) {
      this.pending.add(id);
    }
    this.current = { gameId, store, state: null };
    this.rebuild();
  }

  /** Adds events created on this device; they stay pending until a peer confirms them. */
  async addLocal(events: readonly GameEvent[]): Promise<void> {
    const game = this.requireGame();
    await game.store.addLocal(events);
    for (const event of events) {
      this.pending.add(event.id);
    }
    this.rebuild();
  }

  /** Marks IDs (events or hard-write blocks) as held by at least one peer. */
  confirm(ids: IdSet): void {
    const blocks = this.state?.hardWriteBlocks ?? [];
    const covered = blocks.flatMap((block) =>
      ids.blockIds.includes(block.blockId) ? [block.sourceEventId, ...block.eventIds] : [],
    );
    const sizeBefore = this.pending.size;
    for (const id of [...ids.eventIds, ...covered]) {
      this.pending.delete(id);
    }
    if (this.pending.size !== sizeBefore) {
      this.dependencies.onChange();
    }
  }

  /** Full replay from the stored chain (the design doc's "rebuild state" action). */
  rebuild(): void {
    const game = this.current;
    if (game !== null) {
      game.state = buildGameState(game.store.all(), { gameId: game.gameId });
    }
    this.dependencies.onChange();
  }

  readonly inventory = async (): Promise<Inventory> =>
    this.current === null ? EMPTY_INVENTORY : this.current.store.inventory();

  readonly findMissing = async (ids: IdSet): Promise<IdSet> =>
    this.current === null ? NO_IDS : this.current.store.findMissing(ids);

  readonly loadForPeer = async (ids: IdSet): Promise<readonly GameEvent[]> =>
    this.current === null ? [] : this.current.store.loadForPeer(ids);

  readonly ingest = async (raw: readonly unknown[]): Promise<IngestResult> => {
    if (this.current === null) {
      return { accepted: [], rejectedCount: raw.length };
    }
    const result = await this.current.store.ingest(raw);
    if (result.accepted.length > 0) {
      this.rebuild();
    }
    return result;
  };

  private async persist(events: readonly GameEvent[], origin: EventOrigin): Promise<void> {
    const receivedAt = this.dependencies.clock.now();
    if (origin === 'peer') {
      await this.dependencies.events.insert(events, 'peer', receivedAt);
      return;
    }
    const admin = events.filter((event) => isAdminEvent(event));
    const claims = events.filter((event) => !isAdminEvent(event));
    await this.dependencies.events.insert(admin, 'admin', receivedAt);
    await this.dependencies.events.insert(claims, 'local', receivedAt);
  }

  private requireGame(): OpenGame {
    if (this.current === null) {
      throw new Error('No active game');
    }
    return this.current;
  }
}
