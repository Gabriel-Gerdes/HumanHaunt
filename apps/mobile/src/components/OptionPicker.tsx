import { Pressable, Text, View } from 'react-native';

import { styles } from './OptionPicker.styles';

import type { ReactNode } from 'react';

export interface PickerOption {
  readonly id: string;
  readonly label: string;
  readonly color?: string;
}

interface OptionPickerProperties {
  readonly label: string;
  readonly options: readonly PickerOption[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
}

/** Single choice from a short list, shown as wrapping chips. */
export function OptionPicker({
  label,
  options,
  selectedId,
  onSelect,
}: OptionPickerProperties): ReactNode {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.options} accessibilityRole="radiogroup">
        {options.map((option) => (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ selected: option.id === selectedId }}
            onPress={() => {
              onSelect(option.id);
            }}
            style={[styles.chip, option.id === selectedId && styles.chipSelected]}
          >
            {option.color === undefined ? null : (
              <View style={[styles.swatch, { backgroundColor: option.color }]} />
            )}
            <Text style={styles.chipLabel}>{option.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
