import { useState } from 'react';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { ToggleRow } from '@/components/ToggleRow';
import { parseHostForm, useAppActions } from '@/state';
import { PALETTE } from '@/theme';

import type { HostForm } from '@/state';
import type { ReactNode } from 'react';

const INITIAL_FORM: HostForm = {
  name: '',
  pin: '',
  pointsVisible: true,
  teamsText: '',
  categoriesText: '',
  tasksText: '',
};

export default function HostScreen(): ReactNode {
  const actions = useAppActions();
  const [form, setForm] = useState(INITIAL_FORM);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const field =
    <TKey extends keyof HostForm>(key: TKey) =>
    (value: HostForm[TKey]) => {
      setForm((current) => ({ ...current, [key]: value }));
    };

  const submit = async (): Promise<void> => {
    const parsed = parseHostForm(form, PALETTE);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setIsSubmitting(true);
    const result = await actions.hostGame(parsed.value);
    setIsSubmitting(false);
    setError(result.ok ? null : result.error);
  };

  return (
    <Screen>
      <Card title="Game">
        <TextField label="Name" onChangeText={field('name')} value={form.name} />
        <TextField
          hint="Anyone with this PIN can make admin changes from their phone."
          isSecure
          keyboardType="number-pad"
          label="Admin PIN"
          onChangeText={field('pin')}
          value={form.pin}
        />
        <ToggleRow
          hint="Tasks can override this later."
          isOn={form.pointsVisible}
          label="Show points to players"
          onChange={field('pointsVisible')}
        />
      </Card>
      <Card title="Teams" description="One team per line.">
        <TextField
          isMultiline
          label="Teams"
          onChangeText={field('teamsText')}
          placeholder={'Ghosts\nGhouls'}
          value={form.teamsText}
        />
      </Card>
      <Card title="Categories" description="Optional. One category per line.">
        <TextField
          isMultiline
          label="Categories"
          onChangeText={field('categoriesText')}
          placeholder={'Upstairs\nGarden'}
          value={form.categoriesText}
        />
      </Card>
      <Card title="Tasks" description="One task per line: Title | points | Category.">
        <TextField
          isMultiline
          label="Tasks"
          onChangeText={field('tasksText')}
          placeholder={'Find the candle | 10 | Upstairs\nRing the bell | 20'}
          value={form.tasksText}
        />
      </Card>
      {error === null ? null : <Notice tone="error" message={error} />}
      <Button
        isDisabled={isSubmitting}
        label="Create game"
        onPress={() => {
          void submit();
        }}
      />
    </Screen>
  );
}
