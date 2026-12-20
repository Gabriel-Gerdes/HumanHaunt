import { Alert } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { InfoRow } from '@/components/InfoRow';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { RADIO_STATE_LABELS, formatAgo } from '@/lib/format';
import { useAppActions, useAppSnapshot, useNow } from '@/state';

import type { AppSnapshot } from '@/state';
import type { ReactNode } from 'react';

const REFRESH_MS = 5000;

function NearbyCard({ snapshot, now }: { readonly snapshot: AppSnapshot; readonly now: number }) {
  const { peers } = snapshot.mesh;
  return (
    <Card title="Nearby">
      {peers.length === 0 ? (
        <Notice message="No phones connected right now." />
      ) : (
        peers.map((peer) => (
          <InfoRow
            key={peer.linkId}
            label={peer.displayName ?? 'Connecting…'}
            value={
              peer.gameId === snapshot.activeGameId
                ? `synced ${formatAgo(peer.lastHandshakeAt, now)}`
                : 'other game'
            }
          />
        ))
      )}
    </Card>
  );
}

function GameDataCard({
  snapshot,
  onRebuild,
  onLeave,
}: {
  readonly snapshot: AppSnapshot;
  readonly onRebuild: () => void;
  readonly onLeave: () => void;
}) {
  const { game } = snapshot;
  return (
    <Card title="Game data">
      <InfoRow label="Game code" value={snapshot.activeGameId ?? '—'} />
      <InfoRow label="Version" value={game?.version ?? '—'} />
      <InfoRow label="Events" value={String(game?.eventCount ?? 0)} />
      <InfoRow label="Ignored events" value={String(game?.rejections.length ?? 0)} />
      <InfoRow label="This phone" value={snapshot.user?.displayName ?? '—'} />
      <Button label="Rebuild game state" onPress={onRebuild} variant="secondary" />
      <Button label="Leave game" onPress={onLeave} variant="danger" />
    </Card>
  );
}

export default function SyncScreen(): ReactNode {
  const snapshot = useAppSnapshot();
  const { mesh, pendingEventIds } = snapshot;
  const actions = useAppActions();
  const now = useNow(REFRESH_MS);
  const confirmLeave = () => {
    Alert.alert('Leave this game?', 'Your events stay on this phone if you rejoin later.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => {
          void actions.leaveGame();
        },
      },
    ]);
  };

  return (
    <Screen>
      {mesh.lastError === null ? null : <Notice tone="error" message={mesh.lastError} />}
      <Card title="Mesh">
        <InfoRow label="Bluetooth" value={RADIO_STATE_LABELS[mesh.radio]} />
        <InfoRow label="Nearby phones" value={String(mesh.peers.length)} />
        <InfoRow label="Last handshake" value={formatAgo(mesh.lastHandshakeAt, now)} />
        <InfoRow label="Waiting to share" value={`${String(pendingEventIds.size)} events`} />
        <Button
          label="Restart Bluetooth mesh"
          onPress={() => {
            void actions.restartMesh();
          }}
          variant="secondary"
        />
      </Card>
      <NearbyCard now={now} snapshot={snapshot} />
      <GameDataCard
        onLeave={confirmLeave}
        onRebuild={() => {
          actions.rebuildState();
        }}
        snapshot={snapshot}
      />
    </Screen>
  );
}
