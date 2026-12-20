import type { AdminEventType, GameEventOf } from '../events/schemas';
import type { Draft } from './draft';
import type { RejectionReason } from './types';

export type AdminHandler<TType extends AdminEventType> = (
  draft: Draft,
  event: GameEventOf<TType>,
  index: number,
) => RejectionReason | null;

type AdminHandlers = { readonly [TType in AdminEventType]: AdminHandler<TType> };

function hasCategory(draft: Draft, categoryId: string | null | undefined): boolean {
  return categoryId === null || categoryId === undefined || draft.categories.has(categoryId);
}

const TASK_HANDLERS = {
  admin_task_added: (draft, { payload }, index) => {
    if (draft.tasks.has(payload.taskId)) {
      return 'duplicate_task';
    }
    if (!hasCategory(draft, payload.categoryId)) {
      return 'unknown_category';
    }
    if (payload.phaseId !== null && draft.phases.every((phase) => phase.id !== payload.phaseId)) {
      return 'unknown_phase';
    }
    draft.tasks.set(payload.taskId, {
      id: payload.taskId,
      title: payload.title,
      categoryId: payload.categoryId,
      phaseId: payload.phaseId ?? draft.phases.at(-1)?.id ?? null,
      basePoints: payload.basePoints,
      sortOrder: payload.sortOrder,
      pointsVisible: payload.pointsVisible,
      addedIndex: index,
      isDeleted: false,
    });
    return null;
  },
  admin_task_updated: (draft, { payload }) => {
    const task = draft.tasks.get(payload.taskId);
    if (task === undefined) {
      return 'unknown_task';
    }
    if (task.isDeleted) {
      return 'task_deleted';
    }
    if (!hasCategory(draft, payload.categoryId)) {
      return 'unknown_category';
    }
    task.title = payload.title ?? task.title;
    task.basePoints = payload.basePoints ?? task.basePoints;
    task.sortOrder = payload.sortOrder ?? task.sortOrder;
    task.categoryId = payload.categoryId === undefined ? task.categoryId : payload.categoryId;
    task.pointsVisible =
      payload.pointsVisible === undefined ? task.pointsVisible : payload.pointsVisible;
    return null;
  },
  admin_task_deleted: (draft, { payload }) => {
    const task = draft.tasks.get(payload.taskId);
    if (task === undefined) {
      return 'unknown_task';
    }
    task.isDeleted = true;
    return null;
  },
} satisfies Pick<AdminHandlers, 'admin_task_added' | 'admin_task_updated' | 'admin_task_deleted'>;

const ROSTER_HANDLERS = {
  admin_team_added: (draft, { payload }) => {
    if (draft.teams.has(payload.teamId)) {
      return 'duplicate_team';
    }
    draft.teams.set(payload.teamId, {
      id: payload.teamId,
      name: payload.name,
      color: payload.color,
      sortOrder: payload.sortOrder,
    });
    return null;
  },
  admin_team_renamed: (draft, { payload }) => {
    const team = draft.teams.get(payload.teamId);
    if (team === undefined) {
      return 'unknown_team';
    }
    team.name = payload.name;
    return null;
  },
  admin_category_added: (draft, { payload }) => {
    if (draft.categories.has(payload.categoryId)) {
      return 'duplicate_category';
    }
    const { categoryId, ...rest } = payload;
    draft.categories.set(categoryId, { id: categoryId, ...rest });
    return null;
  },
  admin_category_updated: (draft, { payload }) => {
    const category = draft.categories.get(payload.categoryId);
    if (category === undefined) {
      return 'unknown_category';
    }
    draft.categories.set(category.id, {
      id: category.id,
      name: payload.name ?? category.name,
      color: payload.color ?? category.color,
      sortOrder: payload.sortOrder ?? category.sortOrder,
    });
    return null;
  },
  admin_category_removed: (draft, { payload }) => {
    if (!draft.categories.delete(payload.categoryId)) {
      return 'unknown_category';
    }
    for (const task of draft.tasks.values()) {
      if (task.categoryId === payload.categoryId) {
        task.categoryId = null;
      }
    }
    return null;
  },
} satisfies Pick<
  AdminHandlers,
  | 'admin_team_added'
  | 'admin_team_renamed'
  | 'admin_category_added'
  | 'admin_category_updated'
  | 'admin_category_removed'
>;

const MATCH_HANDLERS = {
  admin_game_created: (draft, event) => {
    if (draft.game !== null) {
      return 'duplicate_game';
    }
    draft.game = {
      gameId: event.gameId,
      createdEventId: event.id,
      name: event.payload.name,
      adminUserIds: event.payload.adminUserIds,
      adminPinHash: event.payload.adminPinHash,
      pointsVisible: event.payload.pointsVisible,
    };
    return null;
  },
  admin_settings_updated: (draft, { payload }) => {
    if (draft.game !== null) {
      draft.game.pointsVisible = payload.pointsVisible;
    }
    return null;
  },
  admin_phase_started: (draft, event, index) => {
    if (draft.phases.some((phase) => phase.id === event.payload.phaseId)) {
      return 'duplicate_phase';
    }
    const { phaseId, ...rest } = event.payload;
    draft.phases.push({ id: phaseId, ...rest, startedAt: event.createdAt, index });
    return null;
  },
  admin_claim_reset: (draft, event) => {
    draft.resets.push({ resetEventId: event.id, payload: event.payload });
    return null;
  },
  admin_game_ended: (draft, { payload }) => {
    draft.ended = { endedAt: payload.endedAt, collectionEndsAt: payload.collectionEndsAt };
    return null;
  },
  admin_hard_write: (draft, event) => {
    if (draft.blocks.has(event.payload.blockId)) {
      return 'duplicate_block';
    }
    draft.blocks.set(event.payload.blockId, {
      blockId: event.payload.blockId,
      eventIds: event.payload.eventIds,
      sourceEventId: event.id,
    });
    return null;
  },
} satisfies Pick<
  AdminHandlers,
  | 'admin_game_created'
  | 'admin_settings_updated'
  | 'admin_phase_started'
  | 'admin_claim_reset'
  | 'admin_game_ended'
  | 'admin_hard_write'
>;

export const ADMIN_HANDLERS: AdminHandlers = {
  ...TASK_HANDLERS,
  ...ROSTER_HANDLERS,
  ...MATCH_HANDLERS,
};
