import { compareClaims } from '../events/ordering';
import { parseGameVersion } from '../version';

import type { ClaimEvent } from '../events/schemas';
import type { Draft } from './draft';
import type { EventRejection, RejectionReason } from './types';

export interface ClaimResolution {
  /** Valid claims per task in lockout order; the first entry is the winner. */
  readonly validClaimsByTask: ReadonlyMap<string, readonly ClaimEvent[]>;
  readonly resetClaimEventIds: ReadonlySet<string>;
  readonly rejections: readonly EventRejection[];
}

function claimFailure(draft: Draft, claim: ClaimEvent, gameMajor: number): RejectionReason | null {
  const task = draft.tasks.get(claim.payload.taskId);
  if (task === undefined) {
    return 'unknown_task';
  }
  if (task.isDeleted) {
    return 'task_deleted';
  }
  if (!draft.teams.has(claim.payload.teamId)) {
    return 'unknown_team';
  }
  if (parseGameVersion(claim.gameVersion).major !== gameMajor) {
    return 'major_mismatch';
  }
  return draft.ended !== null && claim.payload.claimedAt > draft.ended.endedAt
    ? 'after_game_end'
    : null;
}

function collectResets(
  draft: Draft,
  claimsById: ReadonlyMap<string, ClaimEvent>,
): {
  readonly resetIds: Set<string>;
  readonly rejections: EventRejection[];
} {
  const resetIds = new Set<string>();
  const rejections: EventRejection[] = [];
  for (const { resetEventId, payload } of draft.resets) {
    const target = claimsById.get(payload.claimEventId);
    if (target === undefined || target.payload.taskId === payload.taskId) {
      // A reset for a claim that has not synced yet still applies once the claim arrives.
      resetIds.add(payload.claimEventId);
    } else {
      rejections.push({ eventId: resetEventId, reason: 'claim_task_mismatch' });
    }
  }
  return { resetIds, rejections };
}

/**
 * Second replay pass. Claims are validated against the final known entities rather than the
 * entities at their position in replay order, so device clock drift cannot void a claim.
 */
export function resolveClaims(draft: Draft): ClaimResolution {
  const claimsById = new Map(draft.claims.map((claim) => [claim.id, claim]));
  const { resetIds, rejections } = collectResets(draft, claimsById);
  const validClaimsByTask = new Map<string, ClaimEvent[]>();
  if (draft.game === null) {
    const notCreated = draft.claims.map((claim) => ({
      eventId: claim.id,
      reason: 'game_not_created' as const,
    }));
    return {
      validClaimsByTask,
      resetClaimEventIds: resetIds,
      rejections: [...rejections, ...notCreated],
    };
  }
  const gameMajor = parseGameVersion(draft.version).major;
  for (const claim of draft.claims) {
    const reason = claimFailure(draft, claim, gameMajor);
    if (reason !== null) {
      rejections.push({ eventId: claim.id, reason });
    } else if (!resetIds.has(claim.id)) {
      const bucket = validClaimsByTask.get(claim.payload.taskId) ?? [];
      bucket.push(claim);
      validClaimsByTask.set(claim.payload.taskId, bucket);
    }
  }
  for (const bucket of validClaimsByTask.values()) {
    bucket.sort(compareClaims);
  }
  return { validClaimsByTask, resetClaimEventIds: resetIds, rejections };
}
