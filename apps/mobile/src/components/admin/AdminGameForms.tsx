import { useState } from 'react';

import { Button } from '../Button';
import { Card } from '../Card';
import { OptionPicker } from '../OptionPicker';
import { TextField } from '../TextField';

import type { PickerOption } from '../OptionPicker';
import type { ReactNode } from 'react';

const toNonNegative = (text: string): number | null => {
  const value = Number(text);
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 ? value : null;
};

export function AdminPinForm({
  onSubmit,
}: {
  readonly onSubmit: (pin: string) => void;
}): ReactNode {
  const [pin, setPin] = useState('');
  return (
    <Card title="Admin mode" description="Enter the host's admin PIN to manage this game.">
      <TextField isSecure keyboardType="number-pad" label="PIN" onChangeText={setPin} value={pin} />
      <Button
        isDisabled={pin === ''}
        label="Unlock"
        onPress={() => {
          onSubmit(pin);
          setPin('');
        }}
      />
    </Card>
  );
}

export interface PhaseValues {
  readonly name: string;
  readonly boostUnclaimedBy: number;
  readonly boostUnclaimedByPercent: number;
}

export function StartPhaseForm({
  onSubmit,
}: {
  readonly onSubmit: (values: PhaseValues) => void;
}): ReactNode {
  const [name, setName] = useState('');
  const [flat, setFlat] = useState('0');
  const [percent, setPercent] = useState('0');
  const boostUnclaimedBy = toNonNegative(flat);
  const boostUnclaimedByPercent = toNonNegative(percent);
  return (
    <Card title="Start next phase" description="Unclaimed tasks can gain bonus points.">
      <TextField label="Phase name" onChangeText={setName} value={name} />
      <TextField
        keyboardType="number-pad"
        label="Bonus points"
        onChangeText={setFlat}
        value={flat}
      />
      <TextField
        keyboardType="decimal-pad"
        label="Bonus % of base points"
        onChangeText={setPercent}
        value={percent}
      />
      <Button
        isDisabled={
          name.trim() === '' || boostUnclaimedBy === null || boostUnclaimedByPercent === null
        }
        label="Start phase"
        onPress={() => {
          onSubmit({
            name: name.trim(),
            boostUnclaimedBy: Math.round(boostUnclaimedBy ?? 0),
            boostUnclaimedByPercent: boostUnclaimedByPercent ?? 0,
          });
          setName('');
        }}
      />
    </Card>
  );
}

export function RenameTeamForm({
  teams,
  onSubmit,
}: {
  readonly teams: readonly PickerOption[];
  readonly onSubmit: (teamId: string, name: string) => void;
}): ReactNode {
  const [teamId, setTeamId] = useState<string | null>(null);
  const [name, setName] = useState('');
  return (
    <Card title="Rename team">
      <OptionPicker label="Team" onSelect={setTeamId} options={teams} selectedId={teamId} />
      <TextField label="New name" onChangeText={setName} value={name} />
      <Button
        isDisabled={teamId === null || name.trim() === ''}
        label="Rename"
        onPress={() => {
          if (teamId !== null) {
            onSubmit(teamId, name.trim());
          }
          setName('');
        }}
      />
    </Card>
  );
}

export function EndGameForm({
  onSubmit,
}: {
  readonly onSubmit: (minutes: number) => void;
}): ReactNode {
  const [minutes, setMinutes] = useState('15');
  const collectionMinutes = toNonNegative(minutes);
  return (
    <Card
      title="End game"
      description="Claims made before now still count if they sync during the collection window."
    >
      <TextField
        keyboardType="number-pad"
        label="Collection window (minutes)"
        onChangeText={setMinutes}
        value={minutes}
      />
      <Button
        isDisabled={collectionMinutes === null}
        label="End game now"
        onPress={() => {
          onSubmit(collectionMinutes ?? 0);
        }}
        variant="danger"
      />
    </Card>
  );
}
