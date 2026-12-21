"use client";
/* eslint-disable i18n/no-hardcoded-ui-text -- PROTOTYPE: throwaway variant switcher, never shipped. */

// PROTOTYPE: floating bottom bar that cycles `?variant=` on a prototype route.
// Hidden in production builds.

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";

export type PrototypeVariant = { key: string; name: string };

export function PrototypeSwitcher({
  variants,
  current,
}: {
  variants: PrototypeVariant[];
  current: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const index = Math.max(
    0,
    variants.findIndex((variant) => variant.key === current),
  );

  const go = useCallback(
    (step: number) => {
      const next = variants[(index + step + variants.length) % variants.length];
      const params = new URLSearchParams(searchParams.toString());
      params.set("variant", next.key);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [index, pathname, router, searchParams, variants],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      go(event.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  if (process.env.NODE_ENV === "production") return null;

  const variant = variants[index];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(9.75rem+env(safe-area-inset-bottom))] z-[60] flex justify-center lg:bottom-24">
      <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-[oklch(0.2_0.02_260)] p-1 text-white shadow-[0_8px_24px_-6px_oklch(0_0_0/50%)] ring-2 ring-[oklch(0.75_0.15_200)]">
        <button
          type="button"
          onClick={() => go(-1)}
          aria-label="Previous variant"
          className="flex size-9 items-center justify-center rounded-full hover:bg-white/15"
        >
          <ChevronLeftIcon className="size-5" />
        </button>
        <span className="min-w-40 px-1 text-center font-mono text-xs">
          {variant.key} · {variant.name}
        </span>
        <button
          type="button"
          onClick={() => go(1)}
          aria-label="Next variant"
          className="flex size-9 items-center justify-center rounded-full hover:bg-white/15"
        >
          <ChevronRightIcon className="size-5" />
        </button>
      </div>
    </div>
  );
}
