import { router } from 'expo-router';
import { useState } from 'react';

import { Notice } from '@/components/Notice';
import { OptionPicker } from '@/components/OptionPicker';
import { Screen } from '@/components/Screen';
import { useAppActions, useAppSnapshot } from '@/state';

import type { ReactNode } from 'react';

export default function TeamScreen(): ReactNode {
  const { game, selectedTeamId } = useAppSnapshot();
  const actions = useAppActions();
  const [error, setError] = useState<string | null>(null);

  if (game === null) {
    return (
      <Screen>
        <Notice message="Teams appear once the game has synced from a nearby phone." />
      </Screen>
    );
  }

  const select = async (teamId: string): Promise<void> => {
    const result = await actions.selectTeam(teamId);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.back();
  };

  return (
    <Screen>
      <OptionPicker
        label="Your claims count for"
        onSelect={(teamId) => {
          void select(teamId);
        }}
        options={game.teams.map((team) => ({ id: team.id, label: team.name, color: team.color }))}
        selectedId={selectedTeamId}
      />
      {error === null ? null : <Notice tone="error" message={error} />}
    </Screen>
  );
}
