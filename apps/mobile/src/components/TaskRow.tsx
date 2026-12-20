import { Text, View } from 'react-native';

import { colors } from '@/theme';

import { Button } from './Button';
import { styles } from './TaskRow.styles';

import type { ReactNode } from 'react';

export interface TaskRowModel {
  readonly id: string;
  readonly title: string;
  readonly color: string | null;
  /** Null when points are hidden from players. */
  readonly points: number | null;
  readonly winnerName: string | null;
  readonly isPendingSync: boolean;
  /** Number of competing claims; more than one shows a lockout note. */
  readonly claimCount: number;
}

interface TaskRowProperties {
  readonly task: TaskRowModel;
  readonly canClaim: boolean;
  readonly onClaim: (taskId: string) => void;
}

function TaskStatus({ task }: { readonly task: TaskRowModel }) {
  if (task.winnerName === null) {
    return null;
  }
  return (
    <>
      <Text style={styles.meta}>Claimed by {task.winnerName}</Text>
      {task.isPendingSync ? (
        <Text style={styles.pending}>Waiting to reach nearby phones</Text>
      ) : null}
      {task.claimCount > 1 ? (
        <Text style={styles.conflict}>
          {task.claimCount} teams claimed this; the earliest claim wins.
        </Text>
      ) : null}
    </>
  );
}

export function TaskRow({ task, canClaim, onClaim }: TaskRowProperties): ReactNode {
  const isClaimed = task.winnerName !== null;
  return (
    <View style={[styles.row, isClaimed && styles.claimed]}>
      <View style={[styles.colorBar, { backgroundColor: task.color ?? colors.border }]} />
      <View style={styles.body}>
        <Text style={styles.title}>{task.title}</Text>
        <TaskStatus task={task} />
      </View>
      {task.points === null ? null : <Text style={styles.points}>{task.points}</Text>}
      {isClaimed ? null : (
        <Button
          isCompact
          isDisabled={!canClaim}
          label="Claim"
          onPress={() => {
            onClaim(task.id);
          }}
        />
      )}
    </View>
  );
}
