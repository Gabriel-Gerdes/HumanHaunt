import { Text, View } from 'react-native';

import { styles } from './StandingsRow.styles';

import type { ReactNode } from 'react';

interface StandingsRowProperties {
  readonly rank: number;
  readonly name: string;
  readonly color: string;
  /** Null when scores are hidden from players. */
  readonly score: number | null;
  readonly claimedTaskCount: number;
  readonly isOwnTeam: boolean;
}

export function StandingsRow({
  rank,
  name,
  color,
  score,
  claimedTaskCount,
  isOwnTeam,
}: StandingsRowProperties): ReactNode {
  return (
    <View style={[styles.row, isOwnTeam && styles.highlighted]}>
      <Text style={styles.rank}>{rank}</Text>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <View style={styles.body}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.meta}>
          {claimedTaskCount} {claimedTaskCount === 1 ? 'task' : 'tasks'} claimed
          {isOwnTeam ? ' · your team' : ''}
        </Text>
      </View>
      {score === null ? null : <Text style={styles.score}>{score}</Text>}
    </View>
  );
}
