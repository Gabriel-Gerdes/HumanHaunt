import { StyleSheet } from 'react-native';

import { colors, fontSizes, radii, spacing } from '@/theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  claimed: {
    opacity: 0.55,
  },
  colorBar: {
    alignSelf: 'stretch',
    width: 4,
    borderRadius: radii.sm,
  },
  body: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    color: colors.text,
    fontSize: fontSizes.body,
    fontWeight: '600',
  },
  meta: {
    color: colors.textMuted,
    fontSize: fontSizes.caption,
  },
  pending: {
    color: colors.warning,
    fontSize: fontSizes.caption,
    fontWeight: '600',
  },
  conflict: {
    color: colors.textFaint,
    fontSize: fontSizes.caption,
  },
  points: {
    color: colors.accent,
    fontSize: fontSizes.subtitle,
    fontWeight: '700',
    minWidth: 40,
    textAlign: 'right',
  },
});
