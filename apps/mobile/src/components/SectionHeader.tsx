import { Text, View } from 'react-native';

import { colors } from '@/theme';

import { styles } from './SectionHeader.styles';

import type { ReactNode } from 'react';

interface SectionHeaderProperties {
  readonly title: string;
  readonly color: string | null;
  readonly count: number;
}

export function SectionHeader({ title, color, count }: SectionHeaderProperties): ReactNode {
  return (
    <View style={styles.header} accessibilityRole="header">
      <View style={[styles.dot, { backgroundColor: color ?? colors.textFaint }]} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.count}>{count}</Text>
    </View>
  );
}
