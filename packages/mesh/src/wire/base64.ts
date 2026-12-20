const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const PAD = '=';

const LOOKUP = new Map<string, number>(
  Array.from({ length: ALPHABET.length }, (_, index) => [ALPHABET.charAt(index), index]),
);

/** Standard base64 (RFC 4648). Native transports exchange frames with JS as base64 strings. */
export function encodeBase64(bytes: Uint8Array): string {
  let output = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index] ?? 0;
    const b = bytes[index + 1];
    const c = bytes[index + 2];
    const triple = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    output += ALPHABET.charAt((triple >> 18) & 0x3f) + ALPHABET.charAt((triple >> 12) & 0x3f);
    output += b === undefined ? PAD : ALPHABET.charAt((triple >> 6) & 0x3f);
    output += c === undefined ? PAD : ALPHABET.charAt(triple & 0x3f);
  }
  return output;
}

/** Decodes standard base64; returns null for malformed input. */
export function decodeBase64(text: string): Uint8Array | null {
  let end = text.length;
  while (end > 0 && text.charAt(end - 1) === PAD) {
    end -= 1;
  }
  if (end % 4 === 1) {
    return null;
  }
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let index = 0; index < end; index += 1) {
    const value = LOOKUP.get(text.charAt(index));
    if (value === undefined) {
      return null;
    }
    buffer = ((buffer << 6) | value) & 0xff_ff_ff;
    bits += 6;
    if (bits < 8) {
      continue;
    }
    bits -= 8;
    bytes.push((buffer >> bits) & 0xff);
  }
  return Uint8Array.from(bytes);
}
