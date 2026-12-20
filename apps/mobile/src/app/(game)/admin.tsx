import { useState } from 'react';
import { Alert } from 'react-native';

import {
  AdminPinForm,
  EndGameForm,
  RenameTeamForm,
  StartPhaseForm,
} from '@/components/admin/AdminGameForms';
import { AddCategoryForm, AddTaskForm, ResetClaimForm } from '@/components/admin/AdminTaskForms';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { InfoRow } from '@/components/InfoRow';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { ToggleRow } from '@/components/ToggleRow';
import { useAppActions, useAppSnapshot } from '@/state';
import { PALETTE } from '@/theme';

import type { ActionResult, AdminCommand } from '@/state';
import type { ReactNode } from 'react';

type Feedback = { readonly tone: 'success' | 'error'; readonly message: string } | null;

const toFeedback = (result: ActionResult): Feedback =>
  result.ok
    ? { tone: 'success', message: 'Change saved. It spreads to nearby phones automatically.' }
    : { tone: 'error', message: result.error };

export default function AdminScreen(): ReactNode {
  const { game, isAdminUnlocked } = useAppSnapshot();
  const actions = useAppActions();
  const [feedback, setFeedback] = useState<Feedback>(null);

  if (game === null) {
    return (
      <Screen>
        <Notice message="Admin tools appear once the game has synced." />
      </Screen>
    );
  }

  const feedbackNotice =
    feedback === null ? null : <Notice tone={feedback.tone} message={feedback.message} />;

  if (!isAdminUnlocked) {
    return (
      <Screen>
        <AdminPinForm
          onSubmit={(pin) => {
            setFeedback(toFeedback(actions.unlockAdmin(pin)));
          }}
        />
        {feedbackNotice}
      </Screen>
    );
  }

  const submit = async (command: AdminCommand): Promise<void> => {
    setFeedback(toFeedback(await actions.runAdminCommand(command)));
  };
  const run = (command: AdminCommand): void => {
    void submit(command);
  };
  const confirmHardWrite = () => {
    Alert.alert('Seal all events?', 'Creates a hard-write block covering every event so far.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Seal',
        onPress: () => {
          run({ kind: 'hard_write' });
        },
      },
    ]);
  };

  return (
    <Screen>
      {feedbackNotice}
      <Card title={game.name}>
        <InfoRow label="Game code" value={game.gameId} />
        <InfoRow label="Version" value={game.version} />
        <ToggleRow
          isOn={game.pointsVisible}
          label="Show points to players"
          onChange={(pointsVisible) => {
            run({ kind: 'set_points_visible', pointsVisible });
          }}
        />
      </Card>
      <StartPhaseForm
        onSubmit={(phase) => {
          run({ kind: 'start_phase', ...phase });
        }}
      />
      <AddTaskForm
        categories={game.categories.map((category) => ({
          id: category.id,
          label: category.name,
          color: category.color,
        }))}
        onSubmit={(task) => {
          run({ kind: 'add_task', ...task, pointsVisible: null });
        }}
      />
      <ResetClaimForm
        claimedTasks={game.tasks
          .filter((task) => task.winner !== null)
          .map((task) => ({ id: task.id, label: task.title }))}
        onSubmit={(taskId, reason) => {
          run({ kind: 'reset_claim', taskId, reason });
        }}
      />
      <RenameTeamForm
        onSubmit={(teamId, name) => {
          run({ kind: 'rename_team', teamId, name });
        }}
        teams={game.teams.map((team) => ({ id: team.id, label: team.name, color: team.color }))}
      />
      <AddCategoryForm
        onSubmit={(name, color) => {
          run({ kind: 'add_category', name, color });
        }}
        palette={PALETTE}
      />
      <EndGameForm
        onSubmit={(collectionMinutes) => {
          run({ kind: 'end_game', collectionMinutes });
        }}
      />
      <Card title="Maintenance">
        <Button label="Seal events (hard write)" onPress={confirmHardWrite} variant="secondary" />
        <Button
          label="Lock admin mode"
          onPress={() => {
            actions.lockAdmin();
          }}
          variant="secondary"
        />
      </Card>
    </Screen>
  );
}
