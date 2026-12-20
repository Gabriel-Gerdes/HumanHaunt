/**
 * Link-level framing. Every frame starts with [version, kind]. Messages larger than the link's
 * maximum frame size are split into fragments that carry [messageId:u32, index:u16, total:u16],
 * modelled on bitchat's BLE fragmentation.
 */
export const FRAME_VERSION = 1;
export const MIN_FRAME_SIZE = 20;
export const MAX_MESSAGE_BYTES = 1024 * 1024;

const KIND_WHOLE = 0;
const KIND_FRAGMENT = 1;
const WHOLE_HEADER_BYTES = 2;
const FRAGMENT_HEADER_BYTES = 10;
const MAX_FRAGMENTS = 0xff_ff;
const MESSAGE_ID_MODULO = 2 ** 32;

export type DecodedFrame =
  | { readonly kind: 'whole'; readonly payload: Uint8Array }
  | {
      readonly kind: 'fragment';
      readonly messageId: number;
      readonly index: number;
      readonly total: number;
      readonly chunk: Uint8Array;
    };

function wholeFrame(payload: Uint8Array): Uint8Array {
  const frame = new Uint8Array(WHOLE_HEADER_BYTES + payload.length);
  frame[0] = FRAME_VERSION;
  frame[1] = KIND_WHOLE;
  frame.set(payload, WHOLE_HEADER_BYTES);
  return frame;
}

function fragmentFrame(
  header: { readonly messageId: number; readonly index: number; readonly total: number },
  chunk: Uint8Array,
): Uint8Array {
  const frame = new Uint8Array(FRAGMENT_HEADER_BYTES + chunk.length);
  const view = new DataView(frame.buffer);
  view.setUint8(0, FRAME_VERSION);
  view.setUint8(1, KIND_FRAGMENT);
  view.setUint32(2, header.messageId >>> 0);
  view.setUint16(6, header.index);
  view.setUint16(8, header.total);
  frame.set(chunk, FRAGMENT_HEADER_BYTES);
  return frame;
}

/** Returns a generator of fragment message IDs that wraps within the u32 header field. */
export function createMessageIdSequence(): () => number {
  let next = 0;
  return () => {
    next = (next + 1) % MESSAGE_ID_MODULO;
    return next;
  };
}

/** Splits an encoded message into frames no larger than `maxFrameSize` bytes. */
export function encodeFrames(
  payload: Uint8Array,
  maxFrameSize: number,
  messageId: number,
): Uint8Array[] {
  if (maxFrameSize < MIN_FRAME_SIZE) {
    throw new RangeError(
      `Frame size ${String(maxFrameSize)} is below the minimum of ${String(MIN_FRAME_SIZE)}`,
    );
  }
  if (payload.length > MAX_MESSAGE_BYTES) {
    throw new RangeError(`Message of ${String(payload.length)} bytes exceeds the protocol limit`);
  }
  if (payload.length + WHOLE_HEADER_BYTES <= maxFrameSize) {
    return [wholeFrame(payload)];
  }
  const chunkSize = maxFrameSize - FRAGMENT_HEADER_BYTES;
  const total = Math.ceil(payload.length / chunkSize);
  if (total > MAX_FRAGMENTS) {
    throw new RangeError('Message needs too many fragments for this frame size');
  }
  const frames: Uint8Array[] = [];
  for (let index = 0; index < total; index += 1) {
    const chunk = payload.subarray(index * chunkSize, (index + 1) * chunkSize);
    frames.push(fragmentFrame({ messageId, index, total }, chunk));
  }
  return frames;
}

/** Parses one received frame; returns null for frames this protocol version cannot read. */
export function decodeFrame(frame: Uint8Array): DecodedFrame | null {
  if (frame.length < WHOLE_HEADER_BYTES || frame[0] !== FRAME_VERSION) {
    return null;
  }
  if (frame[1] === KIND_WHOLE) {
    return { kind: 'whole', payload: frame.subarray(WHOLE_HEADER_BYTES) };
  }
  if (frame[1] !== KIND_FRAGMENT || frame.length <= FRAGMENT_HEADER_BYTES) {
    return null;
  }
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  const total = view.getUint16(8);
  const index = view.getUint16(6);
  if (total === 0 || index >= total) {
    return null;
  }
  return {
    kind: 'fragment',
    messageId: view.getUint32(2),
    index,
    total,
    chunk: frame.subarray(FRAGMENT_HEADER_BYTES),
  };
}
