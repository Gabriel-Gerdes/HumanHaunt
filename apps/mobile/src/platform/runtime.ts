import { getRandomBytes } from 'expo-crypto';

import type { Clock, RandomBytes } from '@humanhaunt/core';
import type { JitterSource, Scheduler } from '@humanhaunt/mesh';

export const systemClock: Clock = { now: () => Date.now() };

export const secureRandomBytes: RandomBytes = (length) => getRandomBytes(length);

export const timerScheduler: Scheduler = {
  schedule: (callback, delayMs) => {
    const handle = setTimeout(callback, delayMs);
    return () => {
      clearTimeout(handle);
    };
  },
};

/** Timing jitter only; never used for identifiers or anything security relevant. */
export const mathJitter: JitterSource = () => Math.random();
