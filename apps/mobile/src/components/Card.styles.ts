import { StyleSheet } from 'react-native';

import { colors, fontSizes, radii, spacing } from '@/theme';

export const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: {
    color: colors.text,
    fontSize: fontSizes.subtitle,
    fontWeight: '700',
  },
  description: {
    color: colors.textMuted,
    fontSize: fontSizes.body,
  },
});
