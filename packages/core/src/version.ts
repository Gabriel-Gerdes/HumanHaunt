import { z } from 'zod';

import { compareInOrder } from './compare';

/** How much an admin change affects players. See "Game Versioning" in the design doc. */
export type VersionImpact = 'none' | 'patch' | 'minor' | 'major';

export interface GameVersion {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}

const VERSION_PATTERN = /^(?<major>\d{1,6})\.(?<minor>\d{1,6})\.(?<patch>\d{1,6})$/u;

export const GameVersionSchema = z.string().regex(VERSION_PATTERN, 'Expected major.minor.patch');

export const INITIAL_GAME_VERSION = '1.0.0';

/** Highest game major version this build of the app understands. */
export const SUPPORTED_GAME_MAJOR = 1;

const IMPACT_RANK: Readonly<Record<VersionImpact, number>> = {
  none: 0,
  patch: 1,
  minor: 2,
  major: 3,
};

export function parseGameVersion(text: string): GameVersion {
  const groups = VERSION_PATTERN.exec(text)?.groups;
  if (groups === undefined) {
    throw new RangeError(`Invalid game version "${text}"`);
  }
  return {
    major: Number(groups['major']),
    minor: Number(groups['minor']),
    patch: Number(groups['patch']),
  };
}

export function formatGameVersion(version: GameVersion): string {
  return `${String(version.major)}.${String(version.minor)}.${String(version.patch)}`;
}

/** Negative when a < b, zero when equal, positive when a > b. */
export function compareGameVersions(a: string, b: string): number {
  const left = parseGameVersion(a);
  const right = parseGameVersion(b);
  return compareInOrder(
    left.major - right.major,
    left.minor - right.minor,
    left.patch - right.patch,
  );
}

export function bumpGameVersion(current: string, impact: VersionImpact): string {
  const version = parseGameVersion(current);
  switch (impact) {
    case 'none': {
      return current;
    }
    case 'patch': {
      return formatGameVersion({ ...version, patch: version.patch + 1 });
    }
    case 'minor': {
      return formatGameVersion({ major: version.major, minor: version.minor + 1, patch: 0 });
    }
    case 'major': {
      return formatGameVersion({ major: version.major + 1, minor: 0, patch: 0 });
    }
  }
}

export function maxImpact(impacts: readonly VersionImpact[]): VersionImpact {
  let highest: VersionImpact = 'none';
  for (const impact of impacts) {
    if (IMPACT_RANK[impact] > IMPACT_RANK[highest]) {
      highest = impact;
    }
  }
  return highest;
}

export function isSupportedGameVersion(
  version: string,
  supportedMajor = SUPPORTED_GAME_MAJOR,
): boolean {
  return parseGameVersion(version).major <= supportedMajor;
}
