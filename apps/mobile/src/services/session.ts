import { createIdFactory } from '@humanhaunt/core';
import { EventRepository, LocalRepository, migrate } from '@humanhaunt/storage';

import { ActiveGame } from './activeGame';
import { MeshService } from './meshService';

import type { PlatformPorts } from './ports';
import type { LocalUserSnapshot, MeshStatus } from './snapshot';
import type { IdFactory } from '@humanhaunt/core';
import type { IdSet, PeerSnapshot } from '@humanhaunt/mesh';

const DEFAULT_NAME_SUFFIX_LENGTH = 4;

/** Resources that exist once the app has booted. */
export interface Session {
  readonly ids: IdFactory;
  readonly local: LocalRepository;
  readonly game: ActiveGame;
  readonly mesh: MeshService;
  readonly user: LocalUserSnapshot;
}

export interface SessionCallbacks {
  readonly onGameChanged: () => void;
  readonly onMeshStatus: (change: (status: MeshStatus) => MeshStatus) => void;
  readonly onHandshake: (peer: PeerSnapshot) => void;
  readonly onIdsConfirmed: (ids: IdSet) => void;
}

/** Opens storage, ensures the device identity and restores the last active game. */
export async function openSession(
  platform: PlatformPorts,
  callbacks: SessionCallbacks,
): Promise<Session> {
  const driver = await platform.openDatabase();
  await migrate(driver);
  const ids = createIdFactory(platform.randomBytes);
  const local = new LocalRepository(driver);
  const candidateId = ids.next();
  const stored = await local.ensureLocalUser({
    id: candidateId,
    name: `Phone ${candidateId.slice(0, DEFAULT_NAME_SUFFIX_LENGTH).toUpperCase()}`,
    createdAt: platform.clock.now(),
  });
  const user = { id: stored.id, displayName: stored.name };
  const game = new ActiveGame({
    events: new EventRepository(driver),
    clock: platform.clock,
    onChange: callbacks.onGameChanged,
  });
  await game.open(await local.getSetting('active_game_id'));
  const mesh = new MeshService({
    platform,
    identity: { nodeId: user.id, displayName: user.displayName },
    store: game,
    events: {
      onStatus: callbacks.onMeshStatus,
      onHandshake: callbacks.onHandshake,
      onIdsConfirmed: callbacks.onIdsConfirmed,
    },
  });
  return { ids, local, game, mesh, user };
}
