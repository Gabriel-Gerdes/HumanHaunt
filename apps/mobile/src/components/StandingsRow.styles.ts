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
  highlighted: {
    borderColor: colors.accent,
  },
  rank: {
    width: 32,
    color: colors.textMuted,
    fontSize: fontSizes.title,
    fontWeight: '700',
    textAlign: 'center',
  },
  swatch: {
    width: 14,
    height: 14,
    borderRadius: radii.pill,
  },
  body: {
    flex: 1,
    gap: spacing.xs,
  },
  name: {
    color: colors.text,
    fontSize: fontSizes.subtitle,
    fontWeight: '600',
  },
  meta: {
    color: colors.textMuted,
    fontSize: fontSizes.caption,
  },
  score: {
    color: colors.accent,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
});
