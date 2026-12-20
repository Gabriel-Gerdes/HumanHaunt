import { StyleSheet } from 'react-native';

import { colors, fontSizes, radii, spacing } from '@/theme';

export const styles = StyleSheet.create({
  field: {
    gap: spacing.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSizes.caption,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: fontSizes.body,
  },
  multiline: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  hint: {
    color: colors.textFaint,
    fontSize: fontSizes.caption,
  },
});
