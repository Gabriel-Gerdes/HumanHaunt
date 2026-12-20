import type { VersionImpact } from '../version';
import type { AdminEventType } from './schemas';

/** Minimum game-version bump Central Command applies for each kind of admin change. */
export const ADMIN_EVENT_IMPACT: Readonly<Record<AdminEventType, VersionImpact>> = {
  admin_game_created: 'none',
  admin_settings_updated: 'minor',
  admin_team_added: 'minor',
  admin_team_renamed: 'patch',
  admin_category_added: 'minor',
  admin_category_updated: 'patch',
  admin_category_removed: 'minor',
  admin_phase_started: 'minor',
  admin_task_added: 'minor',
  admin_task_updated: 'patch',
  admin_task_deleted: 'minor',
  admin_claim_reset: 'patch',
  admin_game_ended: 'minor',
  admin_hard_write: 'none',
};
