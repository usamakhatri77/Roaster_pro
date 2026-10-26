import { useCallback, useState } from "react";

export interface Position {
  lat: number;
  lng: number;
  /** Radius of uncertainty in metres. */
  accuracy: number;
}

export interface Located {
  position: Position | null;
  /** Why there's no position (permission denied, timeout…). */
  problem?: string;
}

const PROBLEMS: Record<number, string> = {
  1: "Location access is blocked. Allow it for this site in your browser settings.",
  2: "Your location isn't available right now.",
  3: "Finding your location took too long.",
};

/**
 * One-shot GPS reading for clock events. The browser asks for permission the first time.
 * Never watches continuously — location is read only when the person taps a button.
 */
export function useGeolocation() {
  const [locating, setLocating] = useState(false);

  const locate = useCallback(
    () =>
      new Promise<Located>((resolve) => {
        if (typeof navigator === "undefined" || !navigator.geolocation) {
          resolve({ position: null, problem: "This browser can't share your location." });
          return;
        }
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
          (p) => {
            setLocating(false);
            resolve({ position: { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy } });
          },
          (err) => {
            setLocating(false);
            resolve({ position: null, problem: PROBLEMS[err.code] ?? "We couldn't get your location." });
          },
          { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
        );
      }),
    [],
  );

  return { locate, locating };
}
