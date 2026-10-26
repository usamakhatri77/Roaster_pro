import { useCallback, useEffect, useState } from "react";

/**
 * Seconds-remaining timer for "Resend in 30s" buttons.
 *   const [secondsLeft, start] = useCountdown(30); // starts immediately
 *   start(30)                                      // restart
 */
export function useCountdown(initialSeconds = 0) {
  const [endsAt, setEndsAt] = useState(() => Date.now() + initialSeconds * 1000);
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);

  useEffect(() => {
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [endsAt]);

  const start = useCallback((seconds: number) => setEndsAt(Date.now() + seconds * 1000), []);
  return [secondsLeft, start] as const;
}
