import { buildGameState, createClaim, createGamePackage, hashAdminPin } from '@humanhaunt/core';

import { MemoryEventStore } from '../src/memoryEventStore';
import { MeshNode } from '../src/protocol/meshNode';

import type {
  DiscoveredGame,
  LinkRole,
  MeshGame,
  MeshTransport,
  PeerSnapshot,
  Scheduler,
} from '../src/ports';
import type { Clock, EventContext, GameEvent, GameState } from '@humanhaunt/core';

export const GAME: MeshGame = { gameId: 'HH2026', gameName: 'Human Haunt' };

interface Task {
  readonly dueAt: number;
  readonly callback: () => void;
  isCancelled: boolean;
}

/** Deterministic virtual time shared by every node in a test. */
export class VirtualTime implements Clock, Scheduler {
  private current = 1_784_130_000_000;
  private tasks: Task[] = [];

  readonly now = (): number => this.current;

  readonly schedule = (callback: () => void, delayMs: number): (() => void) => {
    const task: Task = { dueAt: this.current + delayMs, callback, isCancelled: false };
    this.tasks.push(task);
    return () => {
      task.isCancelled = true;
    };
  };

  /** Runs the earliest task due no later than `deadline`; returns false when none is due. */
  runNext(deadline: number): boolean {
    this.tasks = this.tasks.filter((task) => !task.isCancelled);
    const next = this.tasks.toSorted((a, b) => a.dueAt - b.dueAt)[0];
    if (next === undefined || next.dueAt > deadline) {
      return false;
    }
    this.tasks = this.tasks.filter((task) => task !== next);
    this.current = Math.max(this.current, next.dueAt);
    next.callback();
    return true;
  }

  advance(ms: number): void {
    this.current += ms;
  }
}

export interface TestNode {
  readonly id: string;
  readonly node: MeshNode;
  readonly store: MemoryEventStore;
  readonly peers: () => readonly PeerSnapshot[];
  readonly joinGame: (game: MeshGame | null) => Promise<void>;
  readonly discovered: DiscoveredGame[];
  /** Every ID a peer confirmed holding, in report order. */
  readonly confirmed: string[];
}

/** In-memory radio: frames are delivered asynchronously and in order, like a real link. */
export class TestNetwork {
  readonly time = new VirtualTime();
  private readonly nodes = new Map<string, TestNode>();
  private readonly links = new Map<
    string,
    { readonly to: string; readonly remoteLinkId: string }
  >();
  private readonly pending = new Set<Promise<void>>();
  private linkCount = 0;

  addNode(
    id: string,
    options: { readonly game?: MeshGame | null; readonly frameSize?: number } = {},
  ): TestNode {
    const game = options.game === undefined ? GAME : options.game;
    let currentGame = game;
    const store = new MemoryEventStore({ gameId: () => currentGame?.gameId ?? null });
    let peers: readonly PeerSnapshot[] = [];
    const discovered: DiscoveredGame[] = [];
    const confirmed: string[] = [];
    const node = new MeshNode({
      identity: { nodeId: id, displayName: id },
      transport: this.transportFor(id),
      store,
      scheduler: this.time,
      clock: this.time,
      jitter: () => 0.5,
      listener: {
        onPeersChanged: (snapshot) => {
          peers = snapshot;
        },
        onGameDiscovered: (found) => {
          discovered.push(found);
        },
        onIdsConfirmed: (ids) => {
          confirmed.push(...ids.blockIds, ...ids.eventIds);
        },
      },
    });
    node.start(game);
    const testNode: TestNode = {
      id,
      node,
      store,
      peers: () => peers,
      discovered,
      confirmed,
      joinGame: async (next) => {
        currentGame = next;
        await node.setGame(next);
      },
    };
    this.nodes.set(id, testNode);
    return testNode;
  }

  async connect(central: TestNode, peripheral: TestNode, frameSize = 185): Promise<void> {
    this.linkCount += 1;
    const aLink = `link-${String(this.linkCount)}-${central.id}`;
    const bLink = `link-${String(this.linkCount)}-${peripheral.id}`;
    this.links.set(aLink, { to: peripheral.id, remoteLinkId: bLink });
    this.links.set(bLink, { to: central.id, remoteLinkId: aLink });
    await Promise.all([
      central.node.onLinkOpened({
        linkId: aLink,
        role: 'central' satisfies LinkRole,
        maxFrameSize: frameSize,
      }),
      peripheral.node.onLinkOpened({ linkId: bLink, role: 'peripheral', maxFrameSize: frameSize }),
    ]);
  }

  /** Delivers all in-flight frames and runs timers due within the horizon (default 1 s). */
  async settle(horizonMs = 1000): Promise<void> {
    const deadline = this.time.now() + horizonMs;
    for (let round = 0; round < 10_000; round += 1) {
      await Promise.all(this.pending);
      await Promise.resolve();
      if (this.pending.size === 0 && !this.time.runNext(deadline)) {
        return;
      }
    }
    throw new Error('network did not settle');
  }

  private transportFor(nodeId: string): MeshTransport {
    return {
      send: async (linkId, frame) => {
        const link = this.links.get(linkId);
        const target = link === undefined ? undefined : this.nodes.get(link.to);
        if (link === undefined || target === undefined) {
          throw new Error(`no link ${linkId} from ${nodeId}`);
        }
        const copy = frame.slice();
        const delivery = (async () => {
          await Promise.resolve();
          await target.node.onFrame(link.remoteLinkId, copy);
        })();
        this.pending.add(delivery);
        void delivery.finally(() => this.pending.delete(delivery));
        await Promise.resolve();
      },
      disconnect: (linkId) => {
        const link = this.links.get(linkId);
        this.links.delete(linkId);
        this.nodes.get(nodeId)?.node.onLinkClosed(linkId);
        if (link === undefined) {
          return;
        }

        this.links.delete(link.remoteLinkId);
        this.nodes.get(link.to)?.node.onLinkClosed(link.remoteLinkId);
      },
    };
  }
}

export function contextFor(userId: string, clock: Clock): EventContext {
  let counter = 0;
  return {
    gameId: GAME.gameId,
    identity: { userId },
    ids: {
      next: () => {
        counter += 1;
        return `${userId}-${String(counter)}`;
      },
    },
    clock,
  };
}

export function seedGame(clock: Clock, taskCount = 3): GameEvent[] {
  const result = createGamePackage(
    {
      name: GAME.gameName,
      pointsVisible: true,
      adminPinHash: hashAdminPin(GAME.gameId, '1234'),
      teams: [
        { name: 'Ghosts', color: '#6633cc' },
        { name: 'Ghouls', color: '#33cc66' },
      ],
      categories: [],
      tasks: Array.from({ length: taskCount }, (_, index) => ({
        title: `Task ${String(index + 1)}`,
        basePoints: 10,
        categoryIndex: null,
      })),
    },
    contextFor('admin', clock),
  );
  if (!result.ok) {
    throw new Error(JSON.stringify(result.error));
  }
  return result.value;
}

export function stateOf(store: MemoryEventStore): GameState {
  const state = buildGameState(store.all(), { gameId: GAME.gameId });
  if (state === null) {
    throw new Error('no game state');
  }
  return state;
}

export function claimFirstTask(
  store: MemoryEventStore,
  userId: string,
  clock: Clock,
  teamIndex = 0,
): GameEvent {
  const state = stateOf(store);
  const task = state.tasks.find((candidate) => candidate.winner === null);
  const team = state.teams.toSorted((a, b) => a.sortOrder - b.sortOrder)[teamIndex];
  if (task === undefined || team === undefined) {
    throw new Error('nothing to claim');
  }
  const result = createClaim(
    state,
    { taskId: task.id, teamId: team.id },
    contextFor(userId, clock),
  );
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.value;
}
