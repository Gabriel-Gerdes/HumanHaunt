import type { AdminPackageError, ClaimError } from '@humanhaunt/core';

export const CLAIM_ERROR_MESSAGES: Readonly<Record<ClaimError, string>> = {
  requires_app_update: 'This game needs a newer version of HumanHaunt.',
  game_ended: 'The game has ended.',
  unknown_task: 'That task no longer exists.',
  already_claimed: 'Another team has already claimed this task.',
  unknown_team: 'Pick your team first.',
  invalid_event: 'The claim could not be created.',
};

export function adminPackageErrorMessage(error: AdminPackageError): string {
  switch (error.code) {
    case 'not_admin': {
      return 'This device is not allowed to make admin changes for this game.';
    }
    case 'empty': {
      return 'There is nothing to submit.';
    }
    case 'invalid_event': {
      return `That change is invalid: ${error.detail}`;
    }
  }
}
