import type { RadioState } from './ports';
import type { GameState } from '@humanhaunt/core';
import type { DiscoveredGame, PeerSnapshot } from '@humanhaunt/mesh';

export interface MeshStatus {
  readonly radio: RadioState;
  readonly isRunning: boolean;
  readonly peers: readonly PeerSnapshot[];
  readonly discoveredGames: readonly DiscoveredGame[];
  /** Last completed handshake with any peer (design doc: `last_handshake_at`). */
  readonly lastHandshakeAt: number | null;
  readonly lastError: string | null;
}

export interface LocalUserSnapshot {
  readonly id: string;
  readonly displayName: string;
}

/** Everything the UI renders. Replaced wholesale on every change. */
export interface AppSnapshot {
  readonly status: 'booting' | 'ready' | 'failed';
  readonly bootError: string | null;
  readonly user: LocalUserSnapshot | null;
  readonly activeGameId: string | null;
  /** Null while no game is active or before its game-created event has synced. */
  readonly game: GameState | null;
  readonly selectedTeamId: string | null;
  readonly isAdminUnlocked: boolean;
  /** Events created here that no peer has confirmed holding yet. */
  readonly pendingEventIds: ReadonlySet<string>;
  readonly mesh: MeshStatus;
}

export const INITIAL_SNAPSHOT: AppSnapshot = {
  status: 'booting',
  bootError: null,
  user: null,
  activeGameId: null,
  game: null,
  selectedTeamId: null,
  isAdminUnlocked: false,
  pendingEventIds: new Set(),
  mesh: {
    radio: 'unknown',
    isRunning: false,
    peers: [],
    discoveredGames: [],
    lastHandshakeAt: null,
    lastError: null,
  },
};
