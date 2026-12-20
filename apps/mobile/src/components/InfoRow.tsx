import { Text, View } from 'react-native';

import { styles } from './InfoRow.styles';

import type { ReactNode } from 'react';

interface InfoRowProperties {
  readonly label: string;
  readonly value: string;
}

export function InfoRow({ label, value }: InfoRowProperties): ReactNode {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}
