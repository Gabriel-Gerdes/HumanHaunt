import { decodeBase64, encodeBase64 } from '@humanhaunt/mesh';

import { MeshTransport as NativeMesh } from '../../modules/mesh-transport';

import type { BluetoothState } from '../../modules/mesh-transport';
import type { LinkInfo, MeshTransport } from '@humanhaunt/mesh';

/** GATT identifiers shared by every HumanHaunt build. Changing them splits the mesh. */
export const MESH_SERVICE_UUID = 'c104bda9-d577-4f15-a6c2-17f2d3e3aa0c';
export const MESH_CHARACTERISTIC_UUID = '93bf2e51-1545-46a2-a259-ad79a95c9924';

export type { BluetoothState } from '../../modules/mesh-transport';

export interface BleTransportHandlers {
  readonly onLinkOpened: (link: LinkInfo) => void;
  readonly onLinkClosed: (linkId: string) => void;
  readonly onFrame: (linkId: string, frame: Uint8Array) => void;
  readonly onStateChanged: (state: BluetoothState) => void;
  readonly onError: (message: string) => void;
}

export interface BleTransport {
  readonly transport: MeshTransport;
  readonly start: () => Promise<void>;
  readonly stop: () => Promise<void>;
  readonly state: () => Promise<BluetoothState>;
  readonly dispose: () => void;
}

/** Adapts the native BLE module to the mesh MeshTransport port. */
export function createBleTransport(handlers: BleTransportHandlers): BleTransport {
  const subscriptions = [
    NativeMesh.addListener('onLinkOpened', (event) => {
      handlers.onLinkOpened({
        linkId: event.linkId,
        role: event.role,
        maxFrameSize: event.maxFrameSize,
      });
    }),
    NativeMesh.addListener('onLinkClosed', (event) => {
      handlers.onLinkClosed(event.linkId);
    }),
    NativeMesh.addListener('onFrame', (event) => {
      const frame = decodeBase64(event.data);
      if (frame !== null) {
        handlers.onFrame(event.linkId, frame);
      }
    }),
    NativeMesh.addListener('onStateChanged', (event) => {
      handlers.onStateChanged(event.state);
    }),
    NativeMesh.addListener('onError', (event) => {
      handlers.onError(event.message);
    }),
  ];
  return {
    transport: {
      send: async (linkId, frame) => NativeMesh.sendAsync(linkId, encodeBase64(frame)),
      disconnect: (linkId) => {
        void NativeMesh.disconnectAsync(linkId);
      },
    },
    start: async () =>
      NativeMesh.startAsync({
        serviceUuid: MESH_SERVICE_UUID,
        characteristicUuid: MESH_CHARACTERISTIC_UUID,
      }),
    stop: async () => NativeMesh.stopAsync(),
    state: async () => NativeMesh.getStateAsync(),
    dispose: () => {
      for (const subscription of subscriptions) {
        subscription.remove();
      }
    },
  };
}
