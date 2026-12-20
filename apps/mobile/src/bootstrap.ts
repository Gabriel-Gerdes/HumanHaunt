import { createBleTransport } from '@/platform/bleTransport';
import { openExpoSqliteDriver } from '@/platform/expoSqliteDriver';
import { canUseBluetooth } from '@/platform/permissions';
import { mathJitter, secureRandomBytes, systemClock, timerScheduler } from '@/platform/runtime';
import { AppController } from '@/services/appController';

import type { PlatformPorts } from '@/services/ports';

/** Composition root: the only place where native adapters meet the application services. */
export function createAppController(): AppController {
  const platform: PlatformPorts = {
    openDatabase: async () => openExpoSqliteDriver(),
    clock: systemClock,
    randomBytes: secureRandomBytes,
    scheduler: timerScheduler,
    jitter: mathJitter,
    createRadio: createBleTransport,
    requestRadioPermissions: canUseBluetooth,
  };
  return new AppController(platform);
}
