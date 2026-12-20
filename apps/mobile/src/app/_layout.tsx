import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AppProvider, useAppSnapshot } from '@/state';
import { colors } from '@/theme';

import type { ReactNode } from 'react';

const SCREEN_OPTIONS = {
  headerStyle: { backgroundColor: colors.background },
  headerTintColor: colors.text,
  contentStyle: { backgroundColor: colors.background },
} as const;

function RootNavigator() {
  const { status, activeGameId } = useAppSnapshot();
  const isReady = status === 'ready';
  const hasGame = activeGameId !== null;
  return (
    <Stack screenOptions={SCREEN_OPTIONS}>
      <Stack.Protected guard={status === 'booting'}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={status === 'failed'}>
        <Stack.Screen name="failed" options={{ title: 'HumanHaunt' }} />
      </Stack.Protected>
      <Stack.Protected guard={isReady && !hasGame}>
        <Stack.Screen name="join" options={{ title: 'Join a game' }} />
        <Stack.Screen name="host" options={{ title: 'Host a game' }} />
      </Stack.Protected>
      <Stack.Protected guard={isReady && hasGame}>
        <Stack.Screen name="(game)" options={{ headerShown: false }} />
        <Stack.Screen name="team" options={{ title: 'Your team', presentation: 'modal' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout(): ReactNode {
  return (
    <AppProvider>
      <StatusBar style="light" />
      <RootNavigator />
    </AppProvider>
  );
}
