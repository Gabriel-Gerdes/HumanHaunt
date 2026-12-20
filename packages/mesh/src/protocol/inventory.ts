import { compareIds, sha256Hex } from '@humanhaunt/core';

import type { IdSet } from '../ports';

/** Order-independent digest of an inventory, compared during periodic sync checks. */
export function inventoryDigest(ids: IdSet): string {
  const blocks = ids.blockIds.toSorted(compareIds).join(',');
  const events = ids.eventIds.toSorted(compareIds).join(',');
  return sha256Hex(`b:${blocks}|e:${events}`);
}

export const EMPTY_INVENTORY_DIGEST = inventoryDigest({ blockIds: [], eventIds: [] });
