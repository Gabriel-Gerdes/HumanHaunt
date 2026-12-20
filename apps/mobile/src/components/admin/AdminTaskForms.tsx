import { useState } from 'react';

import { Button } from '../Button';
import { Card } from '../Card';
import { OptionPicker } from '../OptionPicker';
import { TextField } from '../TextField';

import type { PickerOption } from '../OptionPicker';
import type { ReactNode } from 'react';

const NO_CATEGORY = '__none__';

const toWholeNumber = (text: string): number | null => {
  const value = Number(text);
  return text.trim() !== '' && Number.isSafeInteger(value) && value >= 0 ? value : null;
};

export interface NewTaskValues {
  readonly title: string;
  readonly basePoints: number;
  readonly categoryId: string | null;
}

export function AddTaskForm({
  categories,
  onSubmit,
}: {
  readonly categories: readonly PickerOption[];
  readonly onSubmit: (values: NewTaskValues) => void;
}): ReactNode {
  const [title, setTitle] = useState('');
  const [points, setPoints] = useState('10');
  const [categoryId, setCategoryId] = useState(NO_CATEGORY);
  const basePoints = toWholeNumber(points);
  return (
    <Card title="Add task">
      <TextField label="Title" onChangeText={setTitle} value={title} />
      <TextField keyboardType="number-pad" label="Points" onChangeText={setPoints} value={points} />
      <OptionPicker
        label="Category"
        onSelect={setCategoryId}
        options={[{ id: NO_CATEGORY, label: 'None' }, ...categories]}
        selectedId={categoryId}
      />
      <Button
        isDisabled={title.trim() === '' || basePoints === null}
        label="Add task"
        onPress={() => {
          onSubmit({
            title: title.trim(),
            basePoints: basePoints ?? 0,
            categoryId: categoryId === NO_CATEGORY ? null : categoryId,
          });
          setTitle('');
        }}
      />
    </Card>
  );
}

export function ResetClaimForm({
  claimedTasks,
  onSubmit,
}: {
  readonly claimedTasks: readonly PickerOption[];
  readonly onSubmit: (taskId: string, reason: string) => void;
}): ReactNode {
  const [taskId, setTaskId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  return (
    <Card title="Reset a claim" description="Reopens the task so any team can claim it again.">
      {claimedTasks.length === 0 ? null : (
        <OptionPicker
          label="Claimed task"
          onSelect={setTaskId}
          options={claimedTasks}
          selectedId={taskId}
        />
      )}
      <TextField label="Reason" onChangeText={setReason} value={reason} />
      <Button
        isDisabled={taskId === null || reason.trim() === ''}
        label="Reset claim"
        onPress={() => {
          if (taskId !== null) {
            onSubmit(taskId, reason.trim());
          }
          setTaskId(null);
          setReason('');
        }}
        variant="danger"
      />
    </Card>
  );
}

export function AddCategoryForm({
  palette,
  onSubmit,
}: {
  readonly palette: readonly string[];
  readonly onSubmit: (name: string, color: string) => void;
}): ReactNode {
  const [name, setName] = useState('');
  const [color, setColor] = useState(palette[0] ?? '#888888');
  return (
    <Card title="Add category">
      <TextField label="Name" onChangeText={setName} value={name} />
      <OptionPicker
        label="Color"
        onSelect={setColor}
        options={palette.map((swatch, index) => ({
          id: swatch,
          label: String(index + 1),
          color: swatch,
        }))}
        selectedId={color}
      />
      <Button
        isDisabled={name.trim() === ''}
        label="Add category"
        onPress={() => {
          onSubmit(name.trim(), color);
          setName('');
        }}
      />
    </Card>
  );
}
