import { StyleSheet } from 'react-native';

import { colors, fontSizes, radii, spacing } from '@/theme';

export const styles = StyleSheet.create({
  notice: {
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
  },
  info: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  warning: {
    borderColor: colors.warning,
    backgroundColor: colors.surface,
  },
  error: {
    borderColor: colors.danger,
    backgroundColor: colors.surface,
  },
  success: {
    borderColor: colors.success,
    backgroundColor: colors.surface,
  },
  title: {
    color: colors.text,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  message: {
    color: colors.textMuted,
    fontSize: fontSizes.body,
  },
});
