import { compareGameVersions } from '../version';

import { ADMIN_HANDLERS } from './adminHandlers';

import type { AdminEventType, GameEventOf } from '../events/schemas';
import type { AdminHandler } from './adminHandlers';
import type { Draft } from './draft';
import type { RejectionReason } from './types';

interface Dispatch<TType extends AdminEventType> {
  readonly type: TType;
  readonly event: GameEventOf<TType>;
  readonly index: number;
}

function dispatch<TType extends AdminEventType>(
  draft: Draft,
  { type, event, index }: Dispatch<TType>,
): RejectionReason | null {
  const handler: AdminHandler<TType> = ADMIN_HANDLERS[type];
  return handler(draft, event, index);
}

function preconditionFailure(
  draft: Draft,
  event: GameEventOf<AdminEventType>,
): RejectionReason | null {
  if (event.type === 'admin_game_created') {
    return null;
  }
  if (draft.game === null) {
    return 'game_not_created';
  }
  if (!draft.game.adminUserIds.includes(event.userId)) {
    return 'unauthorized_admin';
  }
  return compareGameVersions(event.gameVersion, draft.version) < 0 ? 'version_regression' : null;
}

/** Applies one admin event to the draft, recording a rejection instead when it is invalid. */
export function applyAdminEvent(
  draft: Draft,
  event: GameEventOf<AdminEventType>,
  index: number,
): void {
  const reason =
    preconditionFailure(draft, event) ?? dispatch(draft, { type: event.type, event, index });
  if (reason !== null) {
    draft.rejections.push({ eventId: event.id, reason });
    return;
  }
  if (
    event.type === 'admin_game_created' ||
    compareGameVersions(event.gameVersion, draft.version) > 0
  ) {
    draft.version = event.gameVersion;
  }
}
