export type RejectionReason =
  | 'game_not_created'
  | 'duplicate_game'
  | 'unauthorized_admin'
  | 'version_regression'
  | 'major_mismatch'
  | 'duplicate_team'
  | 'unknown_team'
  | 'duplicate_category'
  | 'unknown_category'
  | 'duplicate_phase'
  | 'unknown_phase'
  | 'duplicate_task'
  | 'unknown_task'
  | 'task_deleted'
  | 'after_game_end'
  | 'claim_task_mismatch'
  | 'duplicate_block';

export interface EventRejection {
  readonly eventId: string;
  readonly reason: RejectionReason;
}

export interface TeamState {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly sortOrder: number;
  readonly score: number;
  /** Competition ranking: tied teams share a rank and the next rank is skipped (1, 1, 3). */
  readonly rank: number;
  readonly claimedTaskCount: number;
}

export interface CategoryState {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly sortOrder: number;
}

export interface PhaseState {
  readonly id: string;
  readonly name: string;
  readonly startedAt: number;
  readonly boostUnclaimedBy: number;
  readonly boostUnclaimedByPercent: number;
}

export interface TaskWinner {
  readonly teamId: string;
  readonly claimEventId: string;
  readonly claimedAt: number;
  readonly userId: string;
}

export interface TaskState {
  readonly id: string;
  readonly title: string;
  readonly categoryId: string | null;
  readonly phaseId: string | null;
  readonly basePoints: number;
  /** Base points plus every phase boost received while unclaimed. */
  readonly currentPoints: number;
  readonly sortOrder: number;
  /** Effective visibility: per-task override, else the game setting. */
  readonly pointsVisible: boolean;
  readonly winner: TaskWinner | null;
  /** Every valid (non-reset) claim in lockout order; more than one means a resolved conflict. */
  readonly claimEventIds: readonly string[];
}

export interface GameEndState {
  readonly endedAt: number;
  readonly collectionEndsAt: number;
}

export interface HardWriteBlock {
  readonly blockId: string;
  readonly eventIds: readonly string[];
  readonly sourceEventId: string;
}

/** The local JSON game-state document the UI reads. Always derivable by full replay. */
export interface GameState {
  readonly gameId: string;
  readonly name: string;
  readonly version: string;
  /** True when the match runs a game major this app build does not support. */
  readonly requiresAppUpdate: boolean;
  readonly pointsVisible: boolean;
  readonly adminUserIds: readonly string[];
  readonly adminPinHash: string;
  readonly teams: readonly TeamState[];
  readonly categories: readonly CategoryState[];
  readonly phases: readonly PhaseState[];
  readonly activePhaseId: string | null;
  readonly tasks: readonly TaskState[];
  readonly ended: GameEndState | null;
  readonly hardWriteBlocks: readonly HardWriteBlock[];
  readonly resetClaimEventIds: readonly string[];
  readonly rejections: readonly EventRejection[];
  readonly eventCount: number;
  readonly lastEventAt: number | null;
}
