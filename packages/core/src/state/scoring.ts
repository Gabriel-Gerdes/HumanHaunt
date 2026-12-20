import { compareIds, compareInOrder } from '../compare';

import type { ClaimEvent } from '../events/schemas';
import type { DraftPhase, DraftTask, DraftTeam } from './draft';
import type { TaskState, TeamState } from './types';

const PERCENT = 100;

export function phaseBoost(phase: DraftPhase, basePoints: number): number {
  return (
    phase.boostUnclaimedBy + Math.round((basePoints * phase.boostUnclaimedByPercent) / PERCENT)
  );
}

/**
 * A task gains each phase's boost when it existed before that phase started and was still
 * unclaimed at the phase start. Claimed tasks therefore keep the value they were won at.
 */
export function computeCurrentPoints(
  task: DraftTask,
  phases: readonly DraftPhase[],
  winner: ClaimEvent | undefined,
): number {
  let points = task.basePoints;
  for (const phase of phases) {
    const isExistedBefore = phase.index > task.addedIndex;
    const wasUnclaimed = winner === undefined || winner.payload.claimedAt >= phase.startedAt;
    if (isExistedBefore && wasUnclaimed) {
      points += phaseBoost(phase, task.basePoints);
    }
  }
  return points;
}

function compareStanding(
  a: { readonly score: number; readonly sortOrder: number; readonly id: string },
  b: { readonly score: number; readonly sortOrder: number; readonly id: string },
): number {
  return compareInOrder(b.score - a.score, a.sortOrder - b.sortOrder, compareIds(a.id, b.id));
}

/** Scores every team from task winners and assigns competition ranks (1, 1, 3). */
export function computeStandings(
  teams: Iterable<DraftTeam>,
  tasks: readonly TaskState[],
): TeamState[] {
  const totals = new Map<string, { score: number; count: number }>();
  for (const task of tasks) {
    if (task.winner === null) {
      continue;
    }

    const total = totals.get(task.winner.teamId) ?? { score: 0, count: 0 };
    total.score += task.currentPoints;
    total.count += 1;
    totals.set(task.winner.teamId, total);
  }
  const scored = [...teams]
    .map((team) => ({
      ...team,
      score: totals.get(team.id)?.score ?? 0,
      claimedTaskCount: totals.get(team.id)?.count ?? 0,
    }))
    .toSorted(compareStanding);

  const standings: TeamState[] = [];
  for (const [position, team] of scored.entries()) {
    const previous = standings.at(-1);
    const rank = previous?.score === team.score ? previous.rank : position + 1;
    standings.push({ ...team, rank });
  }
  return standings;
}
