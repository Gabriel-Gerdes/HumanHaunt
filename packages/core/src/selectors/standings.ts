import type { GameState, TaskState } from '../state/types';

export type Audience = 'player' | 'admin';

export interface StandingRow {
  readonly teamId: string;
  readonly name: string;
  readonly color: string;
  readonly rank: number;
  readonly claimedTaskCount: number;
  /** Null when exact scores are hidden from this audience. */
  readonly score: number | null;
}

/** Team rankings are always shown; exact scores only when the audience may see them. */
export function selectStandings(state: GameState, audience: Audience): StandingRow[] {
  const isScoreVisible = audience === 'admin' || state.pointsVisible;
  return state.teams.map((team) => ({
    teamId: team.id,
    name: team.name,
    color: team.color,
    rank: team.rank,
    claimedTaskCount: team.claimedTaskCount,
    score: isScoreVisible ? team.score : null,
  }));
}

/** Points to display for a task, or null when hidden from this audience. */
export function visibleTaskPoints(task: TaskState, audience: Audience): number | null {
  return audience === 'admin' || task.pointsVisible ? task.currentPoints : null;
}

export function findTeam(
  state: GameState,
  teamId: string | null,
): GameState['teams'][number] | null {
  return state.teams.find((team) => team.id === teamId) ?? null;
}
