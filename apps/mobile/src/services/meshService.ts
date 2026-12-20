import { MeshNode } from '@humanhaunt/mesh';

import type { PlatformPorts, Radio, RadioState } from './ports';
import type { MeshStatus } from './snapshot';
import type { GameEvent } from '@humanhaunt/core';
import type {
  DiscoveredGame,
  EventStore,
  IdSet,
  MeshGame,
  MeshIdentity,
  PeerSnapshot,
} from '@humanhaunt/mesh';

export interface MeshServiceEvents {
  readonly onStatus: (change: (status: MeshStatus) => MeshStatus) => void;
  readonly onHandshake: (peer: PeerSnapshot) => void;
  readonly onIdsConfirmed: (ids: IdSet) => void;
}

export interface MeshServiceDependencies {
  readonly platform: Pick<
    PlatformPorts,
    'clock' | 'scheduler' | 'jitter' | 'createRadio' | 'requestRadioPermissions'
  >;
  readonly identity: MeshIdentity;
  readonly store: EventStore;
  readonly events: MeshServiceEvents;
}

function withDiscovered(
  games: readonly DiscoveredGame[],
  found: DiscoveredGame,
): readonly DiscoveredGame[] {
  return [...games.filter((game) => game.gameId !== found.gameId), found];
}

/** Runs the BLE radio and the mesh protocol node for this device. */
export class MeshService {
  private readonly node: MeshNode;
  private readonly radio: Radio;

  constructor(private readonly dependencies: MeshServiceDependencies) {
    const { platform, events } = dependencies;
    this.radio = platform.createRadio({
      onLinkOpened: (link) => {
        void this.node.onLinkOpened(link);
      },
      onLinkClosed: (linkId) => {
        this.node.onLinkClosed(linkId);
      },
      onFrame: (linkId, frame) => {
        void this.node.onFrame(linkId, frame);
      },
      onStateChanged: (radio) => {
        this.setRadioState(radio);
      },
      onError: (message) => {
        events.onStatus((status) => ({ ...status, lastError: message }));
      },
    });
    this.node = new MeshNode({
      identity: dependencies.identity,
      transport: this.radio.transport,
      store: dependencies.store,
      scheduler: platform.scheduler,
      clock: platform.clock,
      jitter: platform.jitter,
      listener: {
        onPeersChanged: (peers) => {
          events.onStatus((status) => ({ ...status, peers }));
        },
        onHandshakeComplete: events.onHandshake,
        onIdsConfirmed: events.onIdsConfirmed,
        onGameDiscovered: (found) => {
          events.onStatus((status) => ({
            ...status,
            discoveredGames: withDiscovered(status.discoveredGames, found),
          }));
        },
      },
    });
  }

  /** Asks for permissions and starts advertising and scanning. Failures surface in the status. */
  async start(game: MeshGame | null): Promise<void> {
    const { platform, events } = this.dependencies;
    this.node.start(game);
    const isGranted = await platform.requestRadioPermissions();
    if (!isGranted) {
      this.setRadioState('unauthorized');
      return;
    }
    try {
      await this.radio.start();
      this.setRadioState(await this.radio.state());
      events.onStatus((status) => ({ ...status, isRunning: true, lastError: null }));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      events.onStatus((status) => ({ ...status, isRunning: false, lastError: message }));
    }
  }

  async stop(): Promise<void> {
    this.node.stop();
    await this.radio.stop();
    this.dependencies.events.onStatus((status) => ({ ...status, isRunning: false, peers: [] }));
  }

  async setGame(game: MeshGame | null): Promise<void> {
    await this.node.setGame(game);
  }

  publish(events: readonly GameEvent[]): void {
    this.node.publish(events);
  }

  dispose(): void {
    this.node.stop();
    this.radio.dispose();
  }

  private setRadioState(radio: RadioState): void {
    this.dependencies.events.onStatus((status) => ({ ...status, radio }));
  }
}
