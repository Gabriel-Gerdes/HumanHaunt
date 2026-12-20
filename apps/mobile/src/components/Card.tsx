import { Text, View } from 'react-native';

import { styles } from './Card.styles';

import type { ReactNode } from 'react';

interface CardProperties {
  readonly title?: string;
  readonly description?: string;
  readonly children?: ReactNode;
}

export function Card({ title, description, children }: CardProperties): ReactNode {
  return (
    <View style={styles.card}>
      {title === undefined ? null : <Text style={styles.title}>{title}</Text>}
      {description === undefined ? null : <Text style={styles.description}>{description}</Text>}
      {children}
    </View>
  );
}
