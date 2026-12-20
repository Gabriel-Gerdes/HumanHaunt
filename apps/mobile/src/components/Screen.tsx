import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { styles } from './Screen.styles';

import type { ReactNode } from 'react';

interface ScreenProperties {
  readonly children: ReactNode;
  /** Scrollable screens wrap content in a ScrollView; lists manage their own scrolling. */
  readonly isScrollable?: boolean;
}

export function Screen({ children, isScrollable = true }: ScreenProperties): ReactNode {
  return (
    <SafeAreaView style={styles.root} edges={['left', 'right', 'bottom']}>
      {isScrollable ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={styles.fill}>{children}</View>
      )}
    </SafeAreaView>
  );
}
