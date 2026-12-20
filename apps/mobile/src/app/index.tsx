import { ActivityIndicator } from 'react-native';

import { Screen } from '@/components/Screen';
import { colors } from '@/theme';

import type { ReactNode } from 'react';

/** Shown while storage opens and the mesh starts. */
export default function BootScreen(): ReactNode {
  return (
    <Screen isScrollable={false}>
      <ActivityIndicator color={colors.accent} size="large" />
    </Screen>
  );
}
