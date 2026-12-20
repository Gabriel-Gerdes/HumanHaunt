import { SeenSet } from '../seenSet';
import { SerialQueue } from '../serialQueue';
import { Reassembler } from '../wire/reassembler';

import type { IdSet, LinkInfo, PeerSnapshot } from '../ports';
import type { Hello } from './messages';

const PEER_KNOWN_CAPACITY = 20_000;
const PEER_KNOWN_TTL_MS = 30 * 60_000;

/** Per-link protocol state. */
export class PeerSession {
  readonly reassembler = new Reassembler();
  /** IDs this peer is known to hold; never announce these back (split horizon). */
  readonly peerKnows = new SeenSet(PEER_KNOWN_CAPACITY, PEER_KNOWN_TTL_MS);
  /** Serialises writes so frames of one message are never interleaved with another. */
  readonly outbox = new SerialQueue();
  /** Serialises inbound handling so messages are processed in arrival order. */
  readonly inbox = new SerialQueue();
  private helloMessage: Hello | null = null;
  private handshakeAt: number | null = null;
  private readonly pendingBlockIds = new Set<string>();
  private readonly pendingEventIds = new Set<string>();

  constructor(
    readonly link: LinkInfo,
    readonly connectedAt: number,
  ) {}

  get linkId(): string {
    return this.link.linkId;
  }

  get hello(): Hello | null {
    return this.helloMessage;
  }

  get nodeId(): string | null {
    return this.helloMessage?.nodeId ?? null;
  }

  receivedHello(hello: Hello): void {
    this.helloMessage = hello;
  }

  completedHandshake(at: number): void {
    this.handshakeAt = at;
  }

  /** Accumulates inventory pages until the final page arrives. */
  addInventoryPage(page: IdSet): void {
    for (const id of page.blockIds) {
      this.pendingBlockIds.add(id);
    }
    for (const id of page.eventIds) {
      this.pendingEventIds.add(id);
    }
  }

  takeInventory(): IdSet {
    const inventory = { blockIds: [...this.pendingBlockIds], eventIds: [...this.pendingEventIds] };
    this.pendingBlockIds.clear();
    this.pendingEventIds.clear();
    return inventory;
  }

  snapshot(): PeerSnapshot {
    return {
      linkId: this.link.linkId,
      nodeId: this.helloMessage?.nodeId ?? null,
      displayName: this.helloMessage?.displayName ?? null,
      gameId: this.helloMessage?.gameId ?? null,
      gameName: this.helloMessage?.gameName ?? null,
      role: this.link.role,
      connectedAt: this.connectedAt,
      lastHandshakeAt: this.handshakeAt,
    };
  }
}

/**
 * Two phones can connect to each other twice (each as central). Both sides keep the link on
 * which the node with the smaller ID is the central, so they agree without coordination.
 */
export function isPreferredLink(session: PeerSession, localNodeId: string): boolean {
  const peerNodeId = session.nodeId;
  if (peerNodeId === null) {
    return true;
  }
  const centralNodeId = session.link.role === 'central' ? localNodeId : peerNodeId;
  return centralNodeId === (localNodeId < peerNodeId ? localNodeId : peerNodeId);
}
