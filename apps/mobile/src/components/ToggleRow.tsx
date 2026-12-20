import { Switch, Text, View } from 'react-native';

import { colors } from '@/theme';

import { styles } from './ToggleRow.styles';

import type { ReactNode } from 'react';

interface ToggleRowProperties {
  readonly label: string;
  readonly hint?: string;
  readonly isOn: boolean;
  readonly onChange: (isOn: boolean) => void;
}

export function ToggleRow({ label, hint, isOn, onChange }: ToggleRowProperties): ReactNode {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={styles.label}>{label}</Text>
        {hint === undefined ? null : <Text style={styles.hint}>{hint}</Text>}
      </View>
      <Switch
        accessibilityLabel={label}
        onValueChange={onChange}
        thumbColor={colors.text}
        trackColor={{ false: colors.border, true: colors.accent }}
        value={isOn}
      />
    </View>
  );
}
