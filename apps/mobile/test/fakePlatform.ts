import { webcrypto } from 'node:crypto';

import { createNodeSqliteDriver } from '@humanhaunt/storage/testing';

import { AppController } from '@/services/appController';

import type { PlatformPorts, Radio, RadioHandlers, RadioState } from '@/services/ports';
import type { SqlDriver } from '@humanhaunt/storage';

/** Delays at or above this are periodic background work that tests do not need to run. */
const BACKGROUND_DELAY_MS = 1000;

interface Link {
  readonly peer: FakeRadio;
  readonly remoteLinkId: string;
}

class FakeRadio implements Radio {
  readonly links = new Map<string, Link>();

  constructor(
    readonly name: string,
    readonly handlers: RadioHandlers,
  ) {}

  readonly transport = {
    send: async (linkId: string, frame: Uint8Array): Promise<void> => {
      const link = this.links.get(linkId);
      if (link === undefined) {
        throw new Error(`no link ${linkId}`);
      }
      const copy = frame.slice();
      setTimeout(() => {
        link.peer.handlers.onFrame(link.remoteLinkId, copy);
      }, 0);
    },
    disconnect: (linkId: string): void => {
      const link = this.links.get(linkId);
      this.links.delete(linkId);
      this.handlers.onLinkClosed(linkId);
      if (link === undefined) {
        return;
      }
      link.peer.links.delete(link.remoteLinkId);
      link.peer.handlers.onLinkClosed(link.remoteLinkId);
    },
  };

  private isOn = false;

  readonly start = async (): Promise<void> => {
    this.isOn = true;
    this.handlers.onStateChanged('poweredOn');
  };

  readonly stop = async (): Promise<void> => {
    this.isOn = false;
  };

  readonly state = async (): Promise<RadioState> => (this.isOn ? 'poweredOn' : 'poweredOff');

  readonly dispose = (): void => {
    this.links.clear();
  };
}

export interface Device {
  readonly controller: AppController;
  readonly driver: SqlDriver;
  /** A second controller on the same database, as after an app restart. */
  readonly restart: () => Promise<AppController>;
}

/** In-memory radio space: every device gets its own SQLite database and radio. */
export class RadioNetwork {
  private readonly radios = new Map<string, FakeRadio>();
  private linkCount = 0;

  async addDevice(name: string): Promise<Device> {
    const driver = createNodeSqliteDriver();
    const start = async (): Promise<AppController> => {
      const controller = new AppController(this.platformFor(name, driver));
      await controller.boot();
      return controller;
    };
    return { controller: await start(), driver, restart: start };
  }

  connect(central: string, peripheral: string): void {
    const a = this.radios.get(central);
    const b = this.radios.get(peripheral);
    if (a === undefined || b === undefined) {
      throw new Error('unknown device');
    }
    this.linkCount += 1;
    const aLink = `c:${String(this.linkCount)}`;
    const bLink = `p:${String(this.linkCount)}`;
    a.links.set(aLink, { peer: b, remoteLinkId: bLink });
    b.links.set(bLink, { peer: a, remoteLinkId: aLink });
    a.handlers.onLinkOpened({ linkId: aLink, role: 'central', maxFrameSize: 185 });
    b.handlers.onLinkOpened({ linkId: bLink, role: 'peripheral', maxFrameSize: 185 });
  }

  private platformFor(name: string, driver: SqlDriver): PlatformPorts {
    return {
      openDatabase: async () => driver,
      clock: { now: () => Date.now() },
      randomBytes: (length) => webcrypto.getRandomValues(new Uint8Array(length)),
      scheduler: {
        schedule: (callback, delayMs) => {
          if (delayMs >= BACKGROUND_DELAY_MS) {
            return () => undefined;
          }
          const handle = setTimeout(callback, 0);
          return () => {
            clearTimeout(handle);
          };
        },
      },
      jitter: () => 0.5,
      createRadio: (handlers) => {
        const radio = new FakeRadio(name, handlers);
        this.radios.set(name, radio);
        return radio;
      },
      requestRadioPermissions: async () => true,
    };
  }
}
