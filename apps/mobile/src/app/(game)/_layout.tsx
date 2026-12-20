import { Tabs } from 'expo-router';

import { colors } from '@/theme';

import type { ReactNode } from 'react';

const TAB_OPTIONS = {
  headerStyle: { backgroundColor: colors.background },
  headerTintColor: colors.text,
  tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
  tabBarActiveTintColor: colors.accent,
  tabBarInactiveTintColor: colors.textMuted,
  sceneStyle: { backgroundColor: colors.background },
} as const;

export default function GameTabsLayout(): ReactNode {
  return (
    <Tabs screenOptions={TAB_OPTIONS}>
      <Tabs.Screen name="index" options={{ title: 'Tasks' }} />
      <Tabs.Screen name="standings" options={{ title: 'Standings' }} />
      <Tabs.Screen name="sync" options={{ title: 'Sync' }} />
      <Tabs.Screen name="admin" options={{ title: 'Admin' }} />
    </Tabs>
  );
}
