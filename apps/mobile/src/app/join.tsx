import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { RADIO_STATE_LABELS } from '@/lib/format';
import { useAppActions, useAppSnapshot } from '@/state';

import type { ReactNode } from 'react';

export default function JoinScreen(): ReactNode {
  const { mesh } = useAppSnapshot();
  const actions = useAppActions();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const join = async (gameCode: string): Promise<void> => {
    const result = await actions.joinGame(gameCode);
    setError(result.ok ? null : result.error);
  };

  return (
    <Screen>
      <Notice
        tone={mesh.radio === 'poweredOn' ? 'info' : 'warning'}
        title={RADIO_STATE_LABELS[mesh.radio]}
        message={`${String(mesh.peers.length)} phones nearby. Games appear here as soon as a phone in the game is in range.`}
      />
      <Card title="Nearby games">
        {mesh.discoveredGames.length === 0 ? (
          <Notice message="No games found yet. Stay close to another player." />
        ) : (
          mesh.discoveredGames.map((game) => (
            <Button
              key={game.gameId}
              label={`${game.gameName} (${game.gameId})`}
              onPress={() => {
                void join(game.gameId);
              }}
              variant="secondary"
            />
          ))
        )}
      </Card>
      <Card title="Join with a code" description="Ask the host for the 6-character game code.">
        <TextField
          autoCapitalize="characters"
          label="Game code"
          onChangeText={setCode}
          placeholder="ABC234"
          value={code}
        />
        <Button
          isDisabled={code.trim().length === 0}
          label="Join game"
          onPress={() => {
            void join(code);
          }}
        />
        {error === null ? null : <Notice tone="error" message={error} />}
      </Card>
      <Button
        label="Host a new game"
        onPress={() => {
          router.push('/host');
        }}
        variant="secondary"
      />
    </Screen>
  );
}
