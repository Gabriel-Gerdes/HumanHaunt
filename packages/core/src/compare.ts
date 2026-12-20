/** Returns the first non-zero comparison result, for multi-key sorting. */
export function compareInOrder(...results: readonly number[]): number {
  return results.find((result) => result !== 0) ?? 0;
}

/** Locale-independent string ordering, stable across every device. */
export function compareIds(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}
