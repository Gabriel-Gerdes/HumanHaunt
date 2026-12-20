import { z } from 'zod';

import { IdSchema } from '../ids';
import { GameVersionSchema } from '../version';

import {
  CategoryAddedPayloadSchema,
  CategoryRemovedPayloadSchema,
  CategoryUpdatedPayloadSchema,
  ClaimCreatedPayloadSchema,
  ClaimResetPayloadSchema,
  GameCreatedPayloadSchema,
  GameEndedPayloadSchema,
  HardWritePayloadSchema,
  PhaseStartedPayloadSchema,
  SettingsUpdatedPayloadSchema,
  Sha256HexSchema,
  TaskAddedPayloadSchema,
  TaskDeletedPayloadSchema,
  TaskUpdatedPayloadSchema,
  TeamAddedPayloadSchema,
  TeamRenamedPayloadSchema,
  TimestampSchema,
} from './payloads';

const envelopeFields = {
  id: IdSchema,
  gameId: IdSchema,
  gameVersion: GameVersionSchema,
  createdAt: TimestampSchema,
  userId: IdSchema,
  hash: Sha256HexSchema.optional(),
};

function envelope<const TType extends string, TPayload extends z.ZodType>(
  type: TType,
  payload: TPayload,
): z.ZodObject<
  typeof envelopeFields & { type: z.ZodLiteral<TType>; payload: TPayload },
  z.core.$strict
> {
  return z.strictObject({ ...envelopeFields, type: z.literal(type), payload });
}

export const GameEventSchema = z.discriminatedUnion('type', [
  envelope('claim_created', ClaimCreatedPayloadSchema),
  envelope('admin_game_created', GameCreatedPayloadSchema),
  envelope('admin_settings_updated', SettingsUpdatedPayloadSchema),
  envelope('admin_team_added', TeamAddedPayloadSchema),
  envelope('admin_team_renamed', TeamRenamedPayloadSchema),
  envelope('admin_category_added', CategoryAddedPayloadSchema),
  envelope('admin_category_updated', CategoryUpdatedPayloadSchema),
  envelope('admin_category_removed', CategoryRemovedPayloadSchema),
  envelope('admin_phase_started', PhaseStartedPayloadSchema),
  envelope('admin_task_added', TaskAddedPayloadSchema),
  envelope('admin_task_updated', TaskUpdatedPayloadSchema),
  envelope('admin_task_deleted', TaskDeletedPayloadSchema),
  envelope('admin_claim_reset', ClaimResetPayloadSchema),
  envelope('admin_game_ended', GameEndedPayloadSchema),
  envelope('admin_hard_write', HardWritePayloadSchema),
]);

export type GameEvent = z.infer<typeof GameEventSchema>;
export type GameEventType = GameEvent['type'];
export type GameEventOf<TType extends GameEventType> = Extract<GameEvent, { type: TType }>;
export type PayloadOf<TType extends GameEventType> = GameEventOf<TType>['payload'];

export type ClaimEvent = GameEventOf<'claim_created'>;
export type AdminEvent = Exclude<GameEvent, ClaimEvent>;
export type AdminEventType = AdminEvent['type'];

export function isClaimEvent(event: GameEvent): event is ClaimEvent {
  return event.type === 'claim_created';
}

export function isAdminEvent(event: GameEvent): event is AdminEvent {
  return event.type !== 'claim_created';
}
