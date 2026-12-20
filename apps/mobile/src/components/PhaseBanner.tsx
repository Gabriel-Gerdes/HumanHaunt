import { Pressable, Text, View } from 'react-native';

import { colors } from '@/theme';

import { styles } from './PhaseBanner.styles';

import type { ReactNode } from 'react';

interface PhaseBannerProperties {
  readonly gameName: string;
  readonly phaseName: string | null;
  readonly teamName: string | null;
  readonly teamColor: string | null;
  readonly onChangeTeam: () => void;
}

/** Game and phase heading with the player's team, which doubles as the team switcher. */
export function PhaseBanner({
  gameName,
  phaseName,
  teamName,
  teamColor,
  onChangeTeam,
}: PhaseBannerProperties): ReactNode {
  return (
    <View style={styles.banner}>
      <View style={styles.body}>
        <Text style={styles.eyebrow}>{gameName}</Text>
        <Text style={styles.title}>{phaseName ?? 'Waiting for the first phase'}</Text>
      </View>
      <Pressable
        accessibilityHint="Choose which team your claims count for"
        accessibilityRole="button"
        onPress={onChangeTeam}
        style={styles.team}
      >
        <View style={[styles.swatch, { backgroundColor: teamColor ?? colors.textFaint }]} />
        <Text style={styles.teamName}>{teamName ?? 'Pick team'}</Text>
      </Pressable>
    </View>
  );
}
