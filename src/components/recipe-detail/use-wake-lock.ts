"use client";

import { useEffect, useState } from "react";

/**
 * Keeps the screen awake while `enabled` (Screen Wake Lock API). The lock
 * is released when the page is hidden, so it is requested again when the
 * page becomes visible. Returns whether the browser supports it.
 */
export function useWakeLock(enabled: boolean): { supported: boolean } {
  const [supported] = useState(
    () => typeof navigator !== "undefined" && "wakeLock" in navigator,
  );

  useEffect(() => {
    if (!enabled || !supported) {
      return;
    }

    let sentinel: WakeLockSentinel | undefined;
    let cancelled = false;
    const request = async () => {
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (cancelled) {
          await lock.release();
        } else {
          sentinel = lock;
        }
      } catch {
        // The browser may refuse, for example on low battery.
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void request();
      }
    };

    void request();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void sentinel?.release();
    };
  }, [enabled, supported]);

  return { supported };
}
