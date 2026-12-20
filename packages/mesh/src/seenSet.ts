/**
 * Bounded, expiring set of IDs (bitchat's LRU seen-set: 1000 entries, 5 minute expiry).
 * Used for in-flight request suppression and per-peer split horizon.
 */
export class SeenSet {
  private readonly entries = new Map<string, number>();

  constructor(
    private readonly capacity = 1000,
    private readonly ttlMs = 5 * 60_000,
  ) {}

  get size(): number {
    return this.entries.size;
  }

  add(id: string, now: number): void {
    this.entries.delete(id);
    this.entries.set(id, now);
    while (this.entries.size > this.capacity) {
      const oldest = this.entries.keys().next();
      if (oldest.done === true) {
        return;
      }
      this.entries.delete(oldest.value);
    }
  }

  addAll(ids: Iterable<string>, now: number): void {
    for (const id of ids) {
      this.add(id, now);
    }
  }

  has(id: string, now: number): boolean {
    const seenAt = this.entries.get(id);
    if (seenAt === undefined) {
      return false;
    }
    if (now - seenAt > this.ttlMs) {
      this.entries.delete(id);
      return false;
    }
    return true;
  }

  delete(id: string): void {
    this.entries.delete(id);
  }

  prune(now: number): void {
    for (const [id, seenAt] of this.entries) {
      if (now - seenAt > this.ttlMs) {
        this.entries.delete(id);
      }
    }
  }
}
