import type { Clock, RandomBytes } from '@humanhaunt/core';
import type { JitterSource, LinkInfo, MeshTransport, Scheduler } from '@humanhaunt/mesh';
import type { SqlDriver } from '@humanhaunt/storage';

export type RadioState = 'unknown' | 'unsupported' | 'unauthorized' | 'poweredOff' | 'poweredOn';

export interface RadioHandlers {
  readonly onLinkOpened: (link: LinkInfo) => void;
  readonly onLinkClosed: (linkId: string) => void;
  readonly onFrame: (linkId: string, frame: Uint8Array) => void;
  readonly onStateChanged: (state: RadioState) => void;
  readonly onError: (message: string) => void;
}

/** A byte radio (BLE in production, in-memory in tests). */
export interface Radio {
  readonly transport: MeshTransport;
  readonly start: () => Promise<void>;
  readonly stop: () => Promise<void>;
  readonly state: () => Promise<RadioState>;
  readonly dispose: () => void;
}

/** Everything the services need from the device, injected by the composition root. */
export interface PlatformPorts {
  readonly openDatabase: () => Promise<SqlDriver>;
  readonly clock: Clock;
  readonly randomBytes: RandomBytes;
  readonly scheduler: Scheduler;
  readonly jitter: JitterSource;
  readonly createRadio: (handlers: RadioHandlers) => Radio;
  readonly requestRadioPermissions: () => Promise<boolean>;
}
