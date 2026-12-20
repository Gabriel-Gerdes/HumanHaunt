import type { Clock, GameEvent } from '@humanhaunt/core';

export type LinkRole = 'central' | 'peripheral';

/** A live point-to-point link to one neighbour, as reported by the transport. */
export interface LinkInfo {
  readonly linkId: string;
  /** Our role on this link; used to deterministically drop duplicate links to the same peer. */
  readonly role: LinkRole;
  /** Largest frame the link can carry in one write (e.g. negotiated BLE MTU minus overhead). */
  readonly maxFrameSize: number;
}

/** Byte transport (BLE, TCP, in-memory...). It knows nothing about events or games. */
export interface MeshTransport {
  readonly send: (linkId: string, frame: Uint8Array) => Promise<void>;
  readonly disconnect: (linkId: string) => void;
}

export interface IdSet {
  readonly blockIds: readonly string[];
  readonly eventIds: readonly string[];
}

export interface Inventory extends IdSet {
  /** Digest over the inventory; equal digests mean nothing to exchange. */
  readonly digest: string;
}

export interface IngestResult {
  /** Newly stored events that passed admission. Only these are relayed. */
  readonly accepted: readonly GameEvent[];
  readonly rejectedCount: number;
}

/** The node's view of the local event chain. Implemented by the app on top of storage. */
export interface EventStore {
  readonly inventory: () => Promise<Inventory>;
  /** Of the given IDs, returns those this node does not have yet. */
  readonly findMissing: (ids: IdSet) => Promise<IdSet>;
  /** Full bodies for a peer's request. A block expands to its hard-write event plus covered events. */
  readonly loadForPeer: (ids: IdSet) => Promise<readonly GameEvent[]>;
  /** Validates (core admission) and idempotently stores untrusted events from a peer. */
  readonly ingest: (raw: readonly unknown[]) => Promise<IngestResult>;
}

/** Schedules a callback and returns a function that cancels it. */
export interface Scheduler {
  readonly schedule: (callback: () => void, delayMs: number) => () => void;
}

/** Uniform random number in [0, 1), used only for timing jitter. */
export type JitterSource = () => number;

export interface MeshIdentity {
  readonly nodeId: string;
  readonly displayName: string;
}

export interface MeshGame {
  readonly gameId: string;
  readonly gameName: string;
}

export interface PeerSnapshot {
  readonly linkId: string;
  readonly nodeId: string | null;
  readonly displayName: string | null;
  readonly gameId: string | null;
  readonly gameName: string | null;
  readonly role: LinkRole;
  readonly connectedAt: number;
  readonly lastHandshakeAt: number | null;
}

export interface DiscoveredGame {
  readonly gameId: string;
  readonly gameName: string;
  readonly nodeId: string;
}

export interface MeshListener {
  readonly onEventsImported?: (events: readonly GameEvent[]) => void;
  readonly onPeersChanged?: (peers: readonly PeerSnapshot[]) => void;
  readonly onHandshakeComplete?: (peer: PeerSnapshot) => void;
  readonly onGameDiscovered?: (game: DiscoveredGame) => void;
  /** A peer now holds these IDs (listed in its inventory, or served to it on request). */
  readonly onIdsConfirmed?: (ids: IdSet) => void;
}

export interface MeshConfig {
  /** Interval between digest checks with each peer (bitchat gossips every ~15 s). */
  readonly syncCheckIntervalMs: number;
  /** Relay jitter window; lets duplicate suppression win (bitchat uses 10-220 ms). */
  readonly relayJitterMinMs: number;
  readonly relayJitterMaxMs: number;
  /** How long a requested ID is considered in flight before it may be requested again. */
  readonly requestTimeoutMs: number;
}

export const DEFAULT_MESH_CONFIG: MeshConfig = {
  syncCheckIntervalMs: 15_000,
  relayJitterMinMs: 10,
  relayJitterMaxMs: 220,
  requestTimeoutMs: 20_000,
};

export interface MeshNodeDependencies {
  readonly identity: MeshIdentity;
  readonly transport: MeshTransport;
  readonly store: EventStore;
  readonly scheduler: Scheduler;
  readonly clock: Clock;
  readonly jitter: JitterSource;
  readonly listener?: MeshListener;
  readonly config?: Partial<MeshConfig>;
}
