import { Text, TextInput, View } from 'react-native';

import { colors } from '@/theme';

import { styles } from './TextField.styles';

import type { ReactNode } from 'react';
import type { KeyboardTypeOptions } from 'react-native';

interface TextFieldProperties {
  readonly label: string;
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly placeholder?: string;
  readonly hint?: string;
  readonly keyboardType?: KeyboardTypeOptions;
  readonly isSecure?: boolean;
  readonly isMultiline?: boolean;
  readonly autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  hint,
  keyboardType = 'default',
  isSecure = false,
  isMultiline = false,
  autoCapitalize = 'sentences',
}: TextFieldProperties): ReactNode {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        multiline={isMultiline}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        secureTextEntry={isSecure}
        style={[styles.input, isMultiline && styles.multiline]}
        value={value}
      />
      {hint === undefined ? null : <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}
