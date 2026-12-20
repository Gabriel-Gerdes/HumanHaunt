import { StyleSheet } from 'react-native';

import { colors, fontSizes, spacing } from '@/theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  label: {
    color: colors.text,
    fontSize: fontSizes.body,
  },
  hint: {
    color: colors.textFaint,
    fontSize: fontSizes.caption,
  },
});
