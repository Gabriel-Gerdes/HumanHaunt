import { compareIds, compareInOrder } from '../compare';
import { orderEvents } from '../events/ordering';
import { isClaimEvent } from '../events/schemas';
import { INITIAL_GAME_VERSION, SUPPORTED_GAME_MAJOR, parseGameVersion } from '../version';

import { applyAdminEvent } from './applyAdmin';
import { resolveClaims } from './claims';
import { createDraft } from './draft';
import { computeCurrentPoints, computeStandings } from './scoring';

import type { GameEvent } from '../events/schemas';
import type { ClaimResolution } from './claims';
import type { Draft, DraftGame } from './draft';
import type { GameState, TaskState } from './types';

export interface BuildOptions {
  /** Only events for this game are replayed. */
  readonly gameId: string;
  readonly supportedMajor?: number;
}

function byOrderThenTitle(a: TaskState, b: TaskState): number {
  return compareInOrder(
    a.sortOrder - b.sortOrder,
    compareIds(a.title, b.title),
    compareIds(a.id, b.id),
  );
}

function buildTasks(draft: Draft, game: DraftGame, resolution: ClaimResolution): TaskState[] {
  const tasks: TaskState[] = [];
  for (const task of draft.tasks.values()) {
    if (task.isDeleted) {
      continue;
    }

    const claims = resolution.validClaimsByTask.get(task.id) ?? [];
    const winner = claims[0];
    tasks.push({
      id: task.id,
      title: task.title,
      categoryId: task.categoryId,
      phaseId: task.phaseId,
      basePoints: task.basePoints,
      currentPoints: computeCurrentPoints(task, draft.phases, winner),
      sortOrder: task.sortOrder,
      pointsVisible: task.pointsVisible ?? game.pointsVisible,
      winner:
        winner === undefined
          ? null
          : {
              teamId: winner.payload.teamId,
              claimEventId: winner.id,
              claimedAt: winner.payload.claimedAt,
              userId: winner.userId,
            },
      claimEventIds: claims.map((claim) => claim.id),
    });
  }
  return tasks.toSorted(byOrderThenTitle);
}

function replay(ordered: readonly GameEvent[]): Draft {
  const draft = createDraft(INITIAL_GAME_VERSION);
  for (const [index, event] of ordered.entries()) {
    if (isClaimEvent(event)) {
      draft.claims.push(event);
    } else {
      applyAdminEvent(draft, event, index);
    }
  }
  return draft;
}

/**
 * The Game State Builder: replays every known event in deterministic order and produces the
 * state document. Returns null until the game-created event for `gameId` is known.
 */
export function buildGameState(
  events: Iterable<GameEvent>,
  options: BuildOptions,
): GameState | null {
  const ordered = orderEvents(events).filter((event) => event.gameId === options.gameId);
  const draft = replay(ordered);
  const { game } = draft;
  if (game === null) {
    return null;
  }
  const resolution = resolveClaims(draft);
  const tasks = buildTasks(draft, game, resolution);
  const supportedMajor = options.supportedMajor ?? SUPPORTED_GAME_MAJOR;
  return {
    gameId: game.gameId,
    name: game.name,
    version: draft.version,
    requiresAppUpdate: parseGameVersion(draft.version).major > supportedMajor,
    pointsVisible: game.pointsVisible,
    adminUserIds: game.adminUserIds,
    adminPinHash: game.adminPinHash,
    teams: computeStandings(draft.teams.values(), tasks),
    categories: [...draft.categories.values()].toSorted((a, b) =>
      compareInOrder(a.sortOrder - b.sortOrder, compareIds(a.name, b.name)),
    ),
    phases: draft.phases.map(({ index: _index, ...phase }) => phase),
    activePhaseId: draft.phases.at(-1)?.id ?? null,
    tasks,
    ended: draft.ended,
    hardWriteBlocks: [...draft.blocks.values()],
    resetClaimEventIds: [...resolution.resetClaimEventIds].toSorted(compareIds),
    rejections: [...draft.rejections, ...resolution.rejections],
    eventCount: ordered.length,
    lastEventAt: ordered.at(-1)?.createdAt ?? null,
  };
}
