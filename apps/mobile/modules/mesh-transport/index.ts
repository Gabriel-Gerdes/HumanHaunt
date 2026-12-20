import { NativeModule, requireNativeModule } from 'expo';

export type BluetoothState =
  'unknown' | 'unsupported' | 'unauthorized' | 'poweredOff' | 'poweredOn';
export type NativeLinkRole = 'central' | 'peripheral';

export interface StartOptions {
  readonly serviceUuid: string;
  readonly characteristicUuid: string;
}

/** Events carry frames as base64: the most portable payload encoding across the bridge. */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- Expo's EventsMap needs the implicit index signature only type aliases have.
export type MeshTransportEvents = {
  onLinkOpened: (event: { linkId: string; role: NativeLinkRole; maxFrameSize: number }) => void;
  onLinkClosed: (event: { linkId: string; reason: string }) => void;
  onFrame: (event: { linkId: string; data: string }) => void;
  onStateChanged: (event: { state: BluetoothState }) => void;
  onError: (event: { message: string }) => void;
};

declare class MeshTransportNativeModule extends NativeModule<MeshTransportEvents> {
  startAsync(options: StartOptions): Promise<void>;
  stopAsync(): Promise<void>;
  /** Resolves once the frame has been handed to the radio (one in flight per link). */
  sendAsync(linkId: string, base64Frame: string): Promise<void>;
  disconnectAsync(linkId: string): Promise<void>;
  getStateAsync(): Promise<BluetoothState>;
}

export const MeshTransport = requireNativeModule<MeshTransportNativeModule>('MeshTransport');
