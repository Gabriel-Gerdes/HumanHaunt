import { Pressable, Text } from 'react-native';

import { styles } from './Button.styles';

import type { ReactNode } from 'react';

interface ButtonProperties {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: 'primary' | 'secondary' | 'danger';
  readonly isDisabled?: boolean;
  readonly isCompact?: boolean;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  isDisabled = false,
  isCompact = false,
}: ButtonProperties): ReactNode {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        isCompact && styles.compact,
        pressed && styles.pressed,
        isDisabled && styles.disabled,
      ]}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}
