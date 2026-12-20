import { Text, View } from 'react-native';

import { styles } from './Notice.styles';

import type { ReactNode } from 'react';

interface NoticeProperties {
  readonly tone?: 'info' | 'warning' | 'error' | 'success';
  readonly title?: string;
  readonly message: string;
}

export function Notice({ tone = 'info', title, message }: NoticeProperties): ReactNode {
  return (
    <View
      accessibilityRole={tone === 'error' ? 'alert' : 'summary'}
      style={[styles.notice, styles[tone]]}
    >
      {title === undefined ? null : <Text style={styles.title}>{title}</Text>}
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}
