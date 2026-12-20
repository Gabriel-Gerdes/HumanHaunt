import type { ClaimEvent, PayloadOf } from '../events/schemas';
import type {
  CategoryState,
  EventRejection,
  GameEndState,
  HardWriteBlock,
  PhaseState,
} from './types';

/** Mutable working state used only inside a single replay. */
export interface DraftGame {
  readonly gameId: string;
  readonly createdEventId: string;
  readonly name: string;
  readonly adminUserIds: readonly string[];
  readonly adminPinHash: string;
  pointsVisible: boolean;
}

export interface DraftTeam {
  readonly id: string;
  name: string;
  readonly color: string;
  readonly sortOrder: number;
}

export interface DraftPhase extends PhaseState {
  /** Position of the phase-start event in replay order. */
  readonly index: number;
}

export interface DraftTask {
  readonly id: string;
  title: string;
  categoryId: string | null;
  readonly phaseId: string | null;
  basePoints: number;
  sortOrder: number;
  pointsVisible: boolean | null;
  /** Position of the task-added event in replay order. */
  readonly addedIndex: number;
  isDeleted: boolean;
}

export interface DraftReset {
  readonly resetEventId: string;
  readonly payload: PayloadOf<'admin_claim_reset'>;
}

export interface Draft {
  game: DraftGame | null;
  version: string;
  readonly teams: Map<string, DraftTeam>;
  readonly categories: Map<string, CategoryState>;
  readonly phases: DraftPhase[];
  readonly tasks: Map<string, DraftTask>;
  ended: GameEndState | null;
  readonly blocks: Map<string, HardWriteBlock>;
  readonly resets: DraftReset[];
  readonly claims: ClaimEvent[];
  readonly rejections: EventRejection[];
}

export function createDraft(initialVersion: string): Draft {
  return {
    game: null,
    version: initialVersion,
    teams: new Map(),
    categories: new Map(),
    phases: [],
    tasks: new Map(),
    ended: null,
    blocks: new Map(),
    resets: [],
    claims: [],
    rejections: [],
  };
}
