import { useEffect, useState } from 'react';

const DEFAULT_TICK_MS = 15_000;

/** Current time that re-renders periodically, keeping time reads out of render. */
export function useNow(tickMs = DEFAULT_TICK_MS): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const handle = setInterval(() => {
      setNow(Date.now());
    }, tickMs);
    return () => {
      clearInterval(handle);
    };
  }, [tickMs]);
  return now;
}
