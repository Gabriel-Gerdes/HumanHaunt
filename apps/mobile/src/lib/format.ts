const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;

/** "just now", "5 min ago", "2 h ago", or "never" for missing timestamps. */
export function formatAgo(timestamp: number | null, now: number): string {
  if (timestamp === null) {
    return 'never';
  }
  const elapsed = Math.max(0, now - timestamp);
  if (elapsed < MINUTE_MS) {
    return 'just now';
  }
  if (elapsed < HOUR_MS) {
    return `${String(Math.floor(elapsed / MINUTE_MS))} min ago`;
  }
  return `${String(Math.floor(elapsed / HOUR_MS))} h ago`;
}

export function formatClockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const RADIO_STATE_LABELS = {
  unknown: 'Starting…',
  unsupported: 'Bluetooth LE is not supported on this phone',
  unauthorized: 'Bluetooth permission denied',
  poweredOff: 'Bluetooth is off',
  poweredOn: 'Bluetooth on',
} as const;
