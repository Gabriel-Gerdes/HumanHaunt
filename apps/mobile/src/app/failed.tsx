import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { useAppSnapshot } from '@/state';

import type { ReactNode } from 'react';

export default function FailedScreen(): ReactNode {
  const { bootError } = useAppSnapshot();
  return (
    <Screen>
      <Notice
        tone="error"
        title="HumanHaunt could not start"
        message={bootError ?? 'An unknown error occurred while opening local storage.'}
      />
    </Screen>
  );
}
