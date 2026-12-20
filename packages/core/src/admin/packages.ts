import { stampEvent } from '../events/factory';
import { ADMIN_EVENT_IMPACT } from '../events/impact';
import { fail, ok } from '../result';
import { INITIAL_GAME_VERSION, bumpGameVersion, maxImpact } from '../version';

import type { EventContext, EventDraft } from '../events/factory';
import type { AdminEventType, GameEvent, PayloadOf } from '../events/schemas';
import type { Result } from '../result';
import type { GameState } from '../state/types';

export type AdminEventDraft = Extract<EventDraft, { readonly type: AdminEventType }>;

export type AdminPackageError =
  | { readonly code: 'not_admin' }
  | { readonly code: 'empty' }
  | { readonly code: 'invalid_event'; readonly index: number; readonly detail: string };

/**
 * Stamps a sequence of admin events sharing one resulting game version. Timestamps increase by
 * one millisecond per event so replay order matches the order the host intended.
 */
function stampSequence(
  drafts: readonly AdminEventDraft[],
  context: EventContext,
  gameVersion: string,
  start: number = context.clock.now(),
): Result<GameEvent[], AdminPackageError> {
  const events: GameEvent[] = [];
  for (const [index, draft] of drafts.entries()) {
    const stamped = stampEvent(draft, context, { gameVersion, createdAt: start + index });
    if (!stamped.ok) {
      return fail({ code: 'invalid_event', index, detail: stamped.error });
    }
    events.push(stamped.value);
  }
  return ok(events);
}

/** Creates an admin package against the current game state, bumping the game version. */
export function createAdminPackage(
  state: GameState,
  drafts: readonly AdminEventDraft[],
  context: EventContext,
): Result<GameEvent[], AdminPackageError> {
  if (!state.adminUserIds.includes(context.identity.userId)) {
    return fail({ code: 'not_admin' });
  }
  if (drafts.length === 0) {
    return fail({ code: 'empty' });
  }
  const impact = maxImpact(drafts.map((draft) => ADMIN_EVENT_IMPACT[draft.type]));
  return stampSequence(drafts, context, bumpGameVersion(state.version, impact));
}

export interface NewGameInput {
  readonly name: string;
  readonly pointsVisible: boolean;
  readonly adminPinHash: string;
  readonly teams: readonly Omit<PayloadOf<'admin_team_added'>, 'teamId' | 'sortOrder'>[];
  readonly categories: readonly Omit<
    PayloadOf<'admin_category_added'>,
    'categoryId' | 'sortOrder'
  >[];
  readonly tasks: readonly {
    readonly title: string;
    readonly basePoints: number;
    /** Index into `categories`, or null for uncategorized. */
    readonly categoryIndex: number | null;
  }[];
}

function newGameDrafts(input: NewGameInput, context: EventContext): AdminEventDraft[] {
  const phaseId = context.ids.next();
  const categoryIds = input.categories.map(() => context.ids.next());
  return [
    {
      type: 'admin_game_created',
      payload: {
        name: input.name,
        pointsVisible: input.pointsVisible,
        adminUserIds: [context.identity.userId],
        adminPinHash: input.adminPinHash,
      },
    },
    ...input.teams.map((team, sortOrder): AdminEventDraft => ({
      type: 'admin_team_added',
      payload: { ...team, teamId: context.ids.next(), sortOrder },
    })),
    ...input.categories.map((category, sortOrder): AdminEventDraft => ({
      type: 'admin_category_added',
      payload: { ...category, categoryId: categoryIds[sortOrder] ?? context.ids.next(), sortOrder },
    })),
    {
      type: 'admin_phase_started',
      payload: { phaseId, name: 'Phase 1', boostUnclaimedBy: 0, boostUnclaimedByPercent: 0 },
    },
    ...input.tasks.map((task, sortOrder): AdminEventDraft => ({
      type: 'admin_task_added',
      payload: {
        taskId: context.ids.next(),
        title: task.title,
        basePoints: task.basePoints,
        sortOrder,
        categoryId: task.categoryIndex === null ? null : (categoryIds[task.categoryIndex] ?? null),
        phaseId,
        pointsVisible: null,
      },
    })),
  ];
}

/**
 * The game start package: individual creation events, sealed into one hard-write block so new
 * devices can import the whole start set as a single compact unit.
 */
export function createGamePackage(
  input: NewGameInput,
  context: EventContext,
): Result<GameEvent[], AdminPackageError> {
  const start = context.clock.now();
  const drafts = newGameDrafts(input, context);
  const creation = stampSequence(drafts, context, INITIAL_GAME_VERSION, start);
  if (!creation.ok) {
    return creation;
  }
  const seal = stampSequence(
    [
      {
        type: 'admin_hard_write',
        payload: {
          blockId: context.ids.next(),
          eventIds: creation.value.map((event) => event.id),
        },
      },
    ],
    context,
    INITIAL_GAME_VERSION,
    start + drafts.length,
  );
  return seal.ok ? ok([...creation.value, ...seal.value]) : seal;
}
