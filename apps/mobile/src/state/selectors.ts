import { findTeam, selectStandings, selectTaskSections, visibleTaskPoints } from '@humanhaunt/core';

import type { AppSnapshot } from '@/services/snapshot';
import type { Audience, GameState, StandingRow, TaskState } from '@humanhaunt/core';

export interface TaskListItem {
  readonly id: string;
  readonly title: string;
  readonly color: string | null;
  readonly points: number | null;
  readonly winnerName: string | null;
  readonly isPendingSync: boolean;
  readonly claimCount: number;
}

export interface TaskListSection {
  readonly id: string;
  readonly title: string;
  readonly color: string | null;
  readonly data: readonly TaskListItem[];
}

export function audienceOf(snapshot: AppSnapshot): Audience {
  return snapshot.isAdminUnlocked ? 'admin' : 'player';
}

function toItem(task: TaskState, state: GameState, snapshot: AppSnapshot): TaskListItem {
  const category = state.categories.find((candidate) => candidate.id === task.categoryId);
  const winner = task.winner;
  return {
    id: task.id,
    title: task.title,
    color: category?.color ?? null,
    points: visibleTaskPoints(task, audienceOf(snapshot)),
    winnerName: winner === null ? null : (findTeam(state, winner.teamId)?.name ?? 'Unknown team'),
    isPendingSync: winner !== null && snapshot.pendingEventIds.has(winner.claimEventId),
    claimCount: task.claimEventIds.length,
  };
}

/** Task sections for the player list: categories, "Other", then "Completed". */
export function selectTaskList(snapshot: AppSnapshot, query: string): TaskListSection[] {
  const state = snapshot.game;
  if (state === null) {
    return [];
  }
  return selectTaskSections(state, query).map((section) => ({
    id: section.id,
    title: section.title,
    color: section.color,
    data: section.tasks.map((task) => toItem(task, state, snapshot)),
  }));
}

export function selectStandingsFor(snapshot: AppSnapshot): StandingRow[] {
  return snapshot.game === null
    ? []
    : selectStandings(snapshot.game, audienceOf(snapshot)).toSorted((a, b) =>
        a.rank === b.rank ? a.name.localeCompare(b.name) : a.rank - b.rank,
      );
}

export function selectActivePhaseName(state: GameState): string | null {
  return state.phases.find((phase) => phase.id === state.activePhaseId)?.name ?? null;
}

export function selectOwnTeam(snapshot: AppSnapshot): GameState['teams'][number] | null {
  return snapshot.game === null ? null : findTeam(snapshot.game, snapshot.selectedTeamId);
}

/** Whether claims are still accepted on this device right now. */
export function canClaimAt(snapshot: AppSnapshot, now: number): boolean {
  const state = snapshot.game;
  return (
    state !== null &&
    snapshot.selectedTeamId !== null &&
    !state.requiresAppUpdate &&
    (state.ended === null || now <= state.ended.endedAt)
  );
}
