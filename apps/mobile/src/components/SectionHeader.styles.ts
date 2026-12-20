import { StyleSheet } from 'react-native';

import { colors, fontSizes, radii, spacing } from '@/theme';

export const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radii.pill,
  },
  title: {
    flex: 1,
    color: colors.text,
    fontSize: fontSizes.subtitle,
    fontWeight: '700',
  },
  count: {
    color: colors.textMuted,
    fontSize: fontSizes.caption,
  },
});
