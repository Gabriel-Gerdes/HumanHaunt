import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, SectionList, View } from 'react-native';

import { Notice } from '@/components/Notice';
import { PhaseBanner } from '@/components/PhaseBanner';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { TaskRow } from '@/components/TaskRow';
import { TextField } from '@/components/TextField';
import { formatClockTime } from '@/lib/format';
import {
  canClaimAt,
  selectActivePhaseName,
  selectOwnTeam,
  selectTaskList,
  useAppActions,
  useAppSnapshot,
  useNow,
} from '@/state';
import { styles } from '@/styles/tasksScreen.styles';

import type { AppSnapshot } from '@/state';
import type { ReactNode } from 'react';

function GameNotices({ snapshot, now }: { readonly snapshot: AppSnapshot; readonly now: number }) {
  const state = snapshot.game;
  if (state === null) {
    return null;
  }
  if (state.requiresAppUpdate) {
    return <Notice tone="error" message="This game needs a newer version of HumanHaunt." />;
  }
  if (state.ended !== null) {
    const isCollecting = now <= state.ended.collectionEndsAt;
    return (
      <Notice
        tone="warning"
        title={`Game ended at ${formatClockTime(state.ended.endedAt)}`}
        message={
          isCollecting ? 'Stay nearby so final claims can still sync.' : 'Final results are in.'
        }
      />
    );
  }
  return snapshot.selectedTeamId === null ? (
    <Notice tone="warning" message="Pick your team before claiming tasks." />
  ) : null;
}

export default function TasksScreen(): ReactNode {
  const snapshot = useAppSnapshot();
  const actions = useAppActions();
  const now = useNow();
  const [query, setQuery] = useState('');
  const state = snapshot.game;

  if (state === null) {
    return (
      <Screen>
        <Notice
          title={`Joining ${snapshot.activeGameId ?? ''}`}
          message="Waiting for the game to arrive from a nearby phone. Keep Bluetooth on and stay close to another player."
        />
      </Screen>
    );
  }

  const ownTeam = selectOwnTeam(snapshot);
  const canClaim = canClaimAt(snapshot, now);
  const claim = async (taskId: string): Promise<void> => {
    const result = await actions.claimTask(taskId);
    if (!result.ok) {
      Alert.alert('Could not claim', result.error);
    }
  };

  return (
    <Screen isScrollable={false}>
      <SectionList
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <PhaseBanner
              gameName={state.name}
              onChangeTeam={() => {
                router.push('/team');
              }}
              phaseName={selectActivePhaseName(state)}
              teamColor={ownTeam?.color ?? null}
              teamName={ownTeam?.name ?? null}
            />
            <GameNotices now={now} snapshot={snapshot} />
            <TextField
              autoCapitalize="none"
              label="Search tasks"
              onChangeText={setQuery}
              placeholder="Search by title"
              value={query}
            />
          </View>
        }
        contentContainerStyle={styles.list}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <TaskRow
            canClaim={canClaim}
            onClaim={(taskId) => {
              void claim(taskId);
            }}
            task={item}
          />
        )}
        renderSectionHeader={({ section }) => (
          <SectionHeader color={section.color} count={section.data.length} title={section.title} />
        )}
        sections={selectTaskList(snapshot, query)}
        stickySectionHeadersEnabled
      />
    </Screen>
  );
}
