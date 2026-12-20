import { z } from 'zod';

import { IdSchema } from '../ids';

export const TimestampSchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const HexColorSchema = z.string().regex(/^#[\da-f]{6}$/iu, 'Expected #RRGGBB');
export const Sha256HexSchema = z.string().regex(/^[\da-f]{64}$/u, 'Expected SHA-256 hex digest');

const NameSchema = z.string().trim().min(1).max(60);
const TitleSchema = z.string().trim().min(1).max(200);
const SortOrderSchema = z.number().int().min(-1_000_000).max(1_000_000);
const PointsSchema = z.number().int().min(0).max(1_000_000);

/** System category for claimed tasks; admins cannot create a category with this ID. */
export const COMPLETED_CATEGORY_ID = 'completed';
const CategoryIdSchema = IdSchema.refine((id) => id !== COMPLETED_CATEGORY_ID, {
  error: `"${COMPLETED_CATEGORY_ID}" is a reserved category`,
});

export const MAX_HARD_WRITE_EVENTS = 10_000;

export const ClaimCreatedPayloadSchema = z.strictObject({
  taskId: IdSchema,
  teamId: IdSchema,
  claimedAt: TimestampSchema,
});

export const GameCreatedPayloadSchema = z.strictObject({
  name: NameSchema,
  pointsVisible: z.boolean(),
  adminUserIds: z.array(IdSchema).min(1).max(20),
  adminPinHash: Sha256HexSchema,
});

export const SettingsUpdatedPayloadSchema = z.strictObject({
  pointsVisible: z.boolean(),
});

export const TeamAddedPayloadSchema = z.strictObject({
  teamId: IdSchema,
  name: NameSchema,
  color: HexColorSchema,
  sortOrder: SortOrderSchema,
});

export const TeamRenamedPayloadSchema = z.strictObject({
  teamId: IdSchema,
  name: NameSchema,
});

export const CategoryAddedPayloadSchema = z.strictObject({
  categoryId: CategoryIdSchema,
  name: NameSchema,
  color: HexColorSchema,
  sortOrder: SortOrderSchema,
});

export const CategoryUpdatedPayloadSchema = z.strictObject({
  categoryId: CategoryIdSchema,
  name: NameSchema.optional(),
  color: HexColorSchema.optional(),
  sortOrder: SortOrderSchema.optional(),
});

export const CategoryRemovedPayloadSchema = z.strictObject({
  categoryId: CategoryIdSchema,
});

export const PhaseStartedPayloadSchema = z.strictObject({
  phaseId: IdSchema,
  name: NameSchema,
  /** Flat points added to every task still unclaimed when this phase starts. */
  boostUnclaimedBy: PointsSchema,
  /** Percentage of each unclaimed task's base points added when this phase starts. */
  boostUnclaimedByPercent: z.number().min(0).max(1000),
});

export const TaskAddedPayloadSchema = z.strictObject({
  taskId: IdSchema,
  title: TitleSchema,
  basePoints: PointsSchema,
  sortOrder: SortOrderSchema,
  categoryId: CategoryIdSchema.nullable(),
  /** Phase that released the task; null means the phase active when the event is applied. */
  phaseId: IdSchema.nullable(),
  /** Per-task override of the game-wide point visibility; null inherits the game setting. */
  pointsVisible: z.boolean().nullable(),
});

export const TaskUpdatedPayloadSchema = z.strictObject({
  taskId: IdSchema,
  title: TitleSchema.optional(),
  basePoints: PointsSchema.optional(),
  sortOrder: SortOrderSchema.optional(),
  categoryId: CategoryIdSchema.nullable().optional(),
  pointsVisible: z.boolean().nullable().optional(),
});

export const TaskDeletedPayloadSchema = z.strictObject({
  taskId: IdSchema,
});

export const ClaimResetPayloadSchema = z.strictObject({
  taskId: IdSchema,
  claimEventId: IdSchema,
  reason: z.string().trim().min(1).max(200),
});

export const GameEndedPayloadSchema = z
  .strictObject({
    endedAt: TimestampSchema,
    collectionEndsAt: TimestampSchema,
  })
  .refine((payload) => payload.collectionEndsAt >= payload.endedAt, {
    error: 'collectionEndsAt must not precede endedAt',
  });

export const HardWritePayloadSchema = z.strictObject({
  blockId: IdSchema,
  eventIds: z.array(IdSchema).min(1).max(MAX_HARD_WRITE_EVENTS),
});
