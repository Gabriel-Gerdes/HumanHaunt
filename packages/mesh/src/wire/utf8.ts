const REPLACEMENT_CHARACTER = 0xff_fd;

function pushCodePoint(bytes: number[], codePoint: number): void {
  if (codePoint < 0x80) {
    bytes.push(codePoint);
  } else if (codePoint < 0x8_00) {
    bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
  } else if (codePoint < 0x1_00_00) {
    bytes.push(
      0xe0 | (codePoint >> 12),
      0x80 | ((codePoint >> 6) & 0x3f),
      0x80 | (codePoint & 0x3f),
    );
  } else {
    bytes.push(
      0xf0 | (codePoint >> 18),
      0x80 | ((codePoint >> 12) & 0x3f),
      0x80 | ((codePoint >> 6) & 0x3f),
      0x80 | (codePoint & 0x3f),
    );
  }
}

/** UTF-8 encoder that does not depend on TextEncoder being present in the JS engine. */
export function encodeUtf8(text: string): Uint8Array {
  const bytes: number[] = [];
  for (const character of text) {
    pushCodePoint(bytes, character.codePointAt(0) ?? REPLACEMENT_CHARACTER);
  }
  return Uint8Array.from(bytes);
}

function sequenceLength(lead: number): number {
  if (lead < 0x80) {
    return 1;
  }
  if (lead >= 0xc2 && lead <= 0xdf) {
    return 2;
  }
  if (lead >= 0xe0 && lead <= 0xef) {
    return 3;
  }
  return lead >= 0xf0 && lead <= 0xf4 ? 4 : 0;
}

/** Smallest code point legitimately encoded with N bytes, indexed by N. */
const MIN_CODE_POINT: readonly number[] = [0, 0, 0x80, 0x8_00, 0x1_00_00];

interface DecodedCodePoint {
  readonly codePoint: number;
  readonly length: number;
}

function isAcceptableCodePoint(codePoint: number, length: number): boolean {
  const isOverlong = codePoint < (MIN_CODE_POINT[length] ?? 0);
  const isSurrogate = codePoint >= 0xd8_00 && codePoint <= 0xdf_ff;
  return !isOverlong && !isSurrogate && codePoint <= 0x10_ff_ff;
}

function readMultiByte(bytes: Uint8Array, start: number, length: number): DecodedCodePoint {
  let codePoint = (bytes[start] ?? 0) & (0xff >> (length + 1));
  for (let offset = 1; offset < length; offset += 1) {
    const continuation = bytes[start + offset];
    if (continuation === undefined || (continuation & 0xc0) !== 0x80) {
      return { codePoint: REPLACEMENT_CHARACTER, length: offset };
    }
    codePoint = (codePoint << 6) | (continuation & 0x3f);
  }
  return {
    codePoint: isAcceptableCodePoint(codePoint, length) ? codePoint : REPLACEMENT_CHARACTER,
    length,
  };
}

function readCodePoint(bytes: Uint8Array, start: number): DecodedCodePoint {
  const lead = bytes[start] ?? 0;
  const length = sequenceLength(lead);
  if (length <= 1) {
    return { codePoint: length === 1 ? lead : REPLACEMENT_CHARACTER, length: 1 };
  }
  return readMultiByte(bytes, start, length);
}

/** UTF-8 decoder; malformed sequences become U+FFFD instead of throwing. */
export function decodeUtf8(bytes: Uint8Array): string {
  const parts: string[] = [];
  let index = 0;
  while (index < bytes.length) {
    const { codePoint, length } = readCodePoint(bytes, index);
    parts.push(String.fromCodePoint(codePoint));
    index += length;
  }
  return parts.join('');
}
