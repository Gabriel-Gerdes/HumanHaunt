import { MAX_HARD_WRITE_EVENTS, fail, ok } from '@humanhaunt/core';

import type { AdminEventDraft, GameState, IdFactory, Result } from '@humanhaunt/core';

const MS_PER_MINUTE = 60_000;

/** High-level admin operations offered by the admin screen. */
export type AdminCommand =
  | {
      readonly kind: 'add_task';
      readonly title: string;
      readonly basePoints: number;
      readonly categoryId: string | null;
      readonly pointsVisible: boolean | null;
    }
  | { readonly kind: 'delete_task'; readonly taskId: string }
  | { readonly kind: 'reset_claim'; readonly taskId: string; readonly reason: string }
  | { readonly kind: 'rename_team'; readonly teamId: string; readonly name: string }
  | { readonly kind: 'add_category'; readonly name: string; readonly color: string }
  | {
      readonly kind: 'start_phase';
      readonly name: string;
      readonly boostUnclaimedBy: number;
      readonly boostUnclaimedByPercent: number;
    }
  | { readonly kind: 'set_points_visible'; readonly pointsVisible: boolean }
  | { readonly kind: 'end_game'; readonly collectionMinutes: number }
  | { readonly kind: 'hard_write' };

export interface CommandContext {
  readonly state: GameState;
  readonly ids: IdFactory;
  readonly now: number;
  /** Every event ID currently held, for hard-write blocks. */
  readonly eventIds: readonly string[];
}

const nextSortOrder = (items: readonly { readonly sortOrder: number }[]): number =>
  Math.max(0, ...items.map((item) => item.sortOrder + 1));

function resetClaimDraft(
  command: Extract<AdminCommand, { kind: 'reset_claim' }>,
  state: GameState,
): Result<AdminEventDraft, string> {
  const winner = state.tasks.find((task) => task.id === command.taskId)?.winner;
  if (winner === undefined || winner === null) {
    return fail('That task has no claim to reset.');
  }
  return ok({
    type: 'admin_claim_reset',
    payload: { taskId: command.taskId, claimEventId: winner.claimEventId, reason: command.reason },
  });
}

function hardWriteDraft(context: CommandContext): Result<AdminEventDraft, string> {
  if (context.eventIds.length === 0 || context.eventIds.length > MAX_HARD_WRITE_EVENTS) {
    return fail(`A hard write must cover 1 to ${String(MAX_HARD_WRITE_EVENTS)} events.`);
  }
  return ok({
    type: 'admin_hard_write',
    payload: { blockId: context.ids.next(), eventIds: [...context.eventIds] },
  });
}

/** Turns a command into the admin event it produces, generating IDs and sort orders. */
export function toAdminDraft(
  command: AdminCommand,
  context: CommandContext,
): Result<AdminEventDraft, string> {
  const { state, ids, now } = context;
  switch (command.kind) {
    case 'add_task': {
      const { kind: _kind, ...task } = command;
      return ok({
        type: 'admin_task_added',
        payload: {
          ...task,
          taskId: ids.next(),
          sortOrder: nextSortOrder(state.tasks),
          phaseId: null,
        },
      });
    }
    case 'delete_task': {
      return ok({ type: 'admin_task_deleted', payload: { taskId: command.taskId } });
    }
    case 'reset_claim': {
      return resetClaimDraft(command, state);
    }
    case 'rename_team': {
      return ok({
        type: 'admin_team_renamed',
        payload: { teamId: command.teamId, name: command.name },
      });
    }
    case 'add_category': {
      const payload = {
        categoryId: ids.next(),
        name: command.name,
        color: command.color,
        sortOrder: nextSortOrder(state.categories),
      };
      return ok({ type: 'admin_category_added', payload });
    }
    case 'start_phase': {
      const { kind: _kind, ...phase } = command;
      return ok({ type: 'admin_phase_started', payload: { ...phase, phaseId: ids.next() } });
    }
    case 'set_points_visible': {
      return ok({
        type: 'admin_settings_updated',
        payload: { pointsVisible: command.pointsVisible },
      });
    }
    case 'end_game': {
      const collectionEndsAt = now + command.collectionMinutes * MS_PER_MINUTE;
      return ok({ type: 'admin_game_ended', payload: { endedAt: now, collectionEndsAt } });
    }
    case 'hard_write': {
      return hardWriteDraft(context);
    }
  }
}
