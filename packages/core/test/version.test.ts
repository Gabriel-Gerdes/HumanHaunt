import { describe, expect, it } from 'vitest';

import {
  bumpGameVersion,
  compareGameVersions,
  isSupportedGameVersion,
  maxImpact,
  parseGameVersion,
} from '../src/version';

describe('game versions', () => {
  it('parses and rejects malformed versions', () => {
    expect(parseGameVersion('1.4.2')).toStrictEqual({ major: 1, minor: 4, patch: 2 });
    expect(() => parseGameVersion('1.4')).toThrow(RangeError);
  });

  it('compares numerically rather than lexically', () => {
    expect(compareGameVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareGameVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareGameVersions('1.0.1', '2.0.0')).toBeLessThan(0);
  });

  it('bumps per the design doc examples', () => {
    expect(bumpGameVersion('1.4.2', 'patch')).toBe('1.4.3');
    expect(bumpGameVersion('1.4.2', 'minor')).toBe('1.5.0');
    expect(bumpGameVersion('1.4.2', 'major')).toBe('2.0.0');
    expect(bumpGameVersion('1.4.2', 'none')).toBe('1.4.2');
  });

  it('takes the highest impact of a package', () => {
    expect(maxImpact(['patch', 'minor', 'none'])).toBe('minor');
    expect(maxImpact([])).toBe('none');
  });

  it('flags unsupported majors', () => {
    expect(isSupportedGameVersion('1.9.0', 1)).toBe(true);
    expect(isSupportedGameVersion('2.0.0', 1)).toBe(false);
  });
});
