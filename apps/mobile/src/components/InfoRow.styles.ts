import { StyleSheet } from 'react-native';

import { colors, fontSizes, spacing } from '@/theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSizes.body,
  },
  value: {
    flexShrink: 1,
    color: colors.text,
    fontSize: fontSizes.body,
    fontWeight: '600',
    textAlign: 'right',
  },
});
