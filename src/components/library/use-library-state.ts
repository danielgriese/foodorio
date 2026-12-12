"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useSyncExternalStore } from "react";

import { libraryHref, type LibraryState, parseLibraryState } from "./library-state";

/**
 * The Recipe library state from the URL, and a setter that writes it back.
 * `replace` updates the current history entry (typing in search); other
 * changes push a new entry so Back undoes them.
 */
export function useLibraryState() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const state = useMemo(
    () => parseLibraryState(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );
  const setState = useCallback(
    (next: Partial<LibraryState>, { replace = false } = {}) => {
      const href = libraryHref({ ...state, ...next }).replace(
        /^\/library/,
        pathname,
      );
      if (replace) {
        router.replace(href, { scroll: false });
      } else {
        router.push(href, { scroll: false });
      }
    },
    [pathname, router, state],
  );

  return [state, setState] as const;
}

/** True when the media query matches; false during server render. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
