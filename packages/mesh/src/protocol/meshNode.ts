import { DEFAULT_MESH_CONFIG } from '../ports';
import { SeenSet } from '../seenSet';
import { createMessageIdSequence, decodeFrame, encodeFrames } from '../wire/frames';

import { PROTOCOL_VERSION, decodeMessage, encodeMessage } from './messages';
import {
  announcementMessages,
  eventsMessages,
  inventoryMessages,
  isEmpty,
  requestMessages,
} from './outbound';
import { RelayQueue, idsToRelay, jittered } from './relay';
import { PeerSession, isPreferredLink } from './session';

import type {
  IdSet,
  LinkInfo,
  MeshConfig,
  MeshGame,
  MeshNodeDependencies,
  PeerSnapshot,
} from '../ports';
import type { Hello, MeshMessage, MeshMessageOf } from './messages';
import type { RelayBatch } from './relay';
import type { GameEvent } from '@humanhaunt/core';

const IN_FLIGHT_CAPACITY = 20_000;

/**
 * One node of the HumanHaunt mesh. Implements the design doc's inventory-first handshake,
 * missing-event requests and multi-hop relay over any byte transport.
 */
export class MeshNode {
  private readonly sessions = new Map<string, PeerSession>();
  private readonly inFlight: SeenSet;
  private readonly relay: RelayQueue;
  private readonly config: MeshConfig;
  private game: MeshGame | null = null;
  private readonly messageIds = createMessageIdSequence();
  private cancelTick: (() => void) | null = null;

  constructor(private readonly dependencies: MeshNodeDependencies) {
    this.config = { ...DEFAULT_MESH_CONFIG, ...dependencies.config };
    this.inFlight = new SeenSet(IN_FLIGHT_CAPACITY, this.config.requestTimeoutMs);
    this.relay = new RelayQueue({
      scheduler: dependencies.scheduler,
      jitter: dependencies.jitter,
      config: this.config,
      flush: (batches) => {
        void this.flushRelay(batches);
      },
    });
  }

  start(game: MeshGame | null): void {
    this.game = game;
    this.scheduleTick();
  }

  stop(): void {
    this.cancelTick?.();
    this.cancelTick = null;
    this.relay.clear();
  }

  /** Joins (or leaves) a game and re-handshakes every link. */
  async setGame(game: MeshGame | null): Promise<void> {
    this.game = game;
    await Promise.all([...this.sessions.values()].map(async (session) => this.greet(session)));
  }

  peers(): PeerSnapshot[] {
    return [...this.sessions.values()].map((session) => session.snapshot());
  }

  async onLinkOpened(link: LinkInfo): Promise<void> {
    const session = new PeerSession(link, this.dependencies.clock.now());
    this.sessions.set(link.linkId, session);
    this.notifyPeers();
    await this.greet(session);
  }

  onLinkClosed(linkId: string): void {
    if (this.sessions.delete(linkId)) {
      this.notifyPeers();
    }
  }

  async onFrame(linkId: string, frame: Uint8Array): Promise<void> {
    const session = this.sessions.get(linkId);
    const decoded = decodeFrame(frame);
    if (session === undefined || decoded === null) {
      return;
    }
    const bytes = session.reassembler.accept(decoded, this.dependencies.clock.now());
    const message = bytes === null ? null : decodeMessage(bytes);
    if (message !== null) {
      await session.inbox.run(async () => this.handle(session, message));
    }
  }

  /** Announces locally created events to every peer. */
  publish(events: readonly GameEvent[]): void {
    this.relay.enqueue({
      ids: { blockIds: [], eventIds: events.map((event) => event.id) },
      sourceLinkId: null,
    });
  }

  private async handle(session: PeerSession, message: MeshMessage): Promise<void> {
    if (message.t === 'hello') {
      await this.onHello(session, message);
      return;
    }
    if (message.t === 'error' || !this.sharesGame(session)) {
      return;
    }
    switch (message.t) {
      case 'inventory': {
        await this.onInventory(session, message);
        return;
      }
      case 'request_events': {
        await this.onRequest(session, message);
        return;
      }
      case 'events': {
        await this.onEvents(session, message.events);
        return;
      }
      case 'event_announcement': {
        session.peerKnows.addAll(
          [...message.blockIds, ...message.eventIds],
          this.dependencies.clock.now(),
        );
        await this.requestMissing(session, message);
        return;
      }
      case 'sync_check': {
        await this.onSyncCheck(session, message.digest);
      }
    }
  }

  private async onHello(session: PeerSession, hello: Hello): Promise<void> {
    if (
      hello.protocolVersion !== PROTOCOL_VERSION ||
      hello.nodeId === this.dependencies.identity.nodeId
    ) {
      const detail = `expected protocol ${String(PROTOCOL_VERSION)}`;
      await this.send(session, { t: 'error', code: 'protocol_version', detail });
      this.drop(session);
      return;
    }
    const isRehello = session.hello !== null;
    const wasSharing = this.sharesGame(session);
    session.receivedHello(hello);
    this.dropDuplicateLinks(session);
    if (isRehello && !wasSharing && this.sharesGame(session)) {
      // The peer just joined our game; it ignored the inventory we sent before.
      await this.sendAll(session, inventoryMessages(await this.dependencies.store.inventory()));
    }
    this.reportDiscoveredGame(hello);
    this.notifyPeers();
  }

  private reportDiscoveredGame(hello: Hello): void {
    if (this.game === null && hello.gameId !== null && hello.gameName !== null) {
      this.dependencies.listener?.onGameDiscovered?.({
        gameId: hello.gameId,
        gameName: hello.gameName,
        nodeId: hello.nodeId,
      });
    }
  }

  private async onInventory(session: PeerSession, page: MeshMessageOf<'inventory'>): Promise<void> {
    session.addInventoryPage(page);
    if (!page.isFinal) {
      return;
    }
    const inventory = session.takeInventory();
    const now = this.dependencies.clock.now();
    session.peerKnows.addAll([...inventory.blockIds, ...inventory.eventIds], now);
    this.dependencies.listener?.onIdsConfirmed?.(inventory);
    await this.requestMissing(session, inventory);
    session.completedHandshake(now);
    this.dependencies.listener?.onHandshakeComplete?.(session.snapshot());
    this.notifyPeers();
  }

  private async onRequest(session: PeerSession, request: IdSet): Promise<void> {
    const events = await this.dependencies.store.loadForPeer(request);
    const served: IdSet = { blockIds: request.blockIds, eventIds: events.map((event) => event.id) };
    session.peerKnows.addAll(
      [...served.blockIds, ...served.eventIds],
      this.dependencies.clock.now(),
    );
    await this.sendAll(session, eventsMessages(events));
    this.dependencies.listener?.onIdsConfirmed?.(served);
  }

  private async onEvents(session: PeerSession, raw: readonly unknown[]): Promise<void> {
    const { accepted } = await this.dependencies.store.ingest(raw);
    const acceptedIds = accepted.map((event) => event.id);
    session.peerKnows.addAll(acceptedIds, this.dependencies.clock.now());
    for (const id of acceptedIds) {
      this.inFlight.delete(id);
    }
    if (accepted.length === 0) {
      return;
    }

    this.dependencies.listener?.onEventsImported?.(accepted);
    this.relay.enqueue({
      ids: { blockIds: [], eventIds: acceptedIds },
      sourceLinkId: session.linkId,
    });
  }

  private async onSyncCheck(session: PeerSession, digest: string): Promise<void> {
    const inventory = await this.dependencies.store.inventory();
    if (inventory.digest !== digest) {
      await this.sendAll(session, inventoryMessages(inventory));
    }
  }

  private async requestMissing(session: PeerSession, offered: IdSet): Promise<void> {
    const missing = await this.dependencies.store.findMissing(offered);
    const now = this.dependencies.clock.now();
    const wanted: IdSet = {
      blockIds: missing.blockIds.filter((id) => !this.inFlight.has(id, now)),
      eventIds: missing.eventIds.filter((id) => !this.inFlight.has(id, now)),
    };
    if (isEmpty(wanted)) {
      return;
    }
    this.inFlight.addAll([...wanted.blockIds, ...wanted.eventIds], now);
    await this.sendAll(session, requestMessages(wanted));
  }

  private async flushRelay(batches: readonly RelayBatch[]): Promise<void> {
    const now = this.dependencies.clock.now();
    const sends = [...this.sessions.values()]
      .filter((session) => this.sharesGame(session))
      .map(async (session) => {
        const ids = idsToRelay(batches, session.linkId, (id) => session.peerKnows.has(id, now));
        if (isEmpty(ids)) {
          return;
        }
        session.peerKnows.addAll([...ids.blockIds, ...ids.eventIds], now);
        await this.sendAll(session, announcementMessages(ids));
      });
    await Promise.all(sends);
  }

  private async greet(session: PeerSession): Promise<void> {
    const inventory = await this.dependencies.store.inventory();
    await this.send(session, {
      t: 'hello',
      protocolVersion: PROTOCOL_VERSION,
      nodeId: this.dependencies.identity.nodeId,
      displayName: this.dependencies.identity.displayName,
      gameId: this.game?.gameId ?? null,
      gameName: this.game?.gameName ?? null,
      digest: inventory.digest,
    });
    if (this.game !== null) {
      await this.sendAll(session, inventoryMessages(inventory));
    }
  }

  private scheduleTick(): void {
    const delay = jittered(this.config.syncCheckIntervalMs, this.dependencies.jitter());
    this.cancelTick = this.dependencies.scheduler.schedule(() => {
      void this.tick();
      this.scheduleTick();
    }, delay);
  }

  private async tick(): Promise<void> {
    const now = this.dependencies.clock.now();
    this.inFlight.prune(now);
    const inventory = await this.dependencies.store.inventory();
    const checks = [...this.sessions.values()].map(async (session) => {
      session.reassembler.prune(now);
      if (this.sharesGame(session)) {
        await this.send(session, { t: 'sync_check', digest: inventory.digest });
      }
    });
    await Promise.all(checks);
  }

  private dropDuplicateLinks(session: PeerSession): void {
    const duplicates = [...this.sessions.values()].filter(
      (other) => other !== session && other.nodeId !== null && other.nodeId === session.nodeId,
    );
    for (const other of duplicates) {
      this.drop(isPreferredLink(session, this.dependencies.identity.nodeId) ? other : session);
    }
  }

  private drop(session: PeerSession): void {
    this.sessions.delete(session.linkId);
    this.dependencies.transport.disconnect(session.linkId);
    this.notifyPeers();
  }

  private sharesGame(session: PeerSession): boolean {
    return this.game !== null && session.hello?.gameId === this.game.gameId;
  }

  private async sendAll(session: PeerSession, messages: readonly MeshMessage[]): Promise<void> {
    for (const message of messages) {
      await this.send(session, message);
    }
  }

  private async send(session: PeerSession, message: MeshMessage): Promise<void> {
    const frames = encodeFrames(
      encodeMessage(message),
      session.link.maxFrameSize,
      this.messageIds(),
    );
    await session.outbox.run(async () => {
      try {
        for (const frame of frames) {
          await this.dependencies.transport.send(session.linkId, frame);
        }
      } catch {
        // The transport reports the broken link through onLinkClosed.
      }
    });
  }

  private notifyPeers(): void {
    this.dependencies.listener?.onPeersChanged?.(this.peers());
  }
}
