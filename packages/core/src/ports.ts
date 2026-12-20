/** Source of wall-clock time in epoch milliseconds. */
export interface Clock {
  readonly now: () => number;
}

/** Cryptographically secure random bytes, provided by the platform. */
export type RandomBytes = (length: number) => Uint8Array;

/** Produces globally unique identifiers for events, tasks, teams, etc. */
export interface IdFactory {
  readonly next: () => string;
}

/** The originating node of locally created events. */
export interface LocalIdentity {
  readonly userId: string;
}
