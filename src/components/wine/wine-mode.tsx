"use client";

import { ChefHatIcon, WineIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

/**
 * Foodorio has two modes, Recipes and Wine. The path says which one shows;
 * the Household screen belongs to both and keeps the last one. This device
 * remembers the last mode, and the app opens in it.
 */
export type AppMode = "recipes" | "wine";

const STORAGE_KEY = "foodorio-mode";

function storedMode(): AppMode {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "wine" ? "wine" : "recipes";
  } catch {
    return "recipes";
  }
}

const inWine = (pathname: string) => pathname === "/wine" || pathname.startsWith("/wine/");
const never = () => () => undefined;

export function useAppMode(): AppMode {
  const pathname = usePathname();
  const stored = useSyncExternalStore(never, storedMode, () => "recipes" as const);

  if (inWine(pathname)) {
    return "wine";
  }
  return pathname.startsWith("/household") ? stored : "recipes";
}

/** True once this page load has shown its first screen. */
let started = false;

/** Remembers the mode, and opens the app at the Cellar when Wine was last. */
export function useRememberedMode() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const first = !started;
    started = true;

    if (first && pathname === "/" && storedMode() === "wine") {
      router.replace("/wine");
      return;
    }
    if (!pathname.startsWith("/household")) {
      try {
        window.localStorage.setItem(STORAGE_KEY, inWine(pathname) ? "wine" : "recipes");
      } catch {
        // Private mode without storage: the app opens in Recipes.
      }
    }
  }, [pathname, router]);
}

const MODES = [
  { mode: "recipes", href: "/", icon: ChefHatIcon },
  { mode: "wine", href: "/wine", icon: WineIcon },
] as const;

/** Recipes | Wine, at the top of both Home screens and of the sidebar. */
export function ModeSwitch({ className }: { className?: string }) {
  const { t } = useTranslation("nav");
  const active = useAppMode();

  return (
    <nav
      aria-label={t("mode.label")}
      className={cn("flex items-center rounded-full bg-secondary p-0.5", className)}
    >
      {MODES.map(({ mode, href, icon: Icon }) => (
        <Link
          key={mode}
          href={href}
          aria-current={active === mode ? "true" : undefined}
          className={cn(
            "flex h-10 flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
            active === mode
              ? "bg-foreground text-background"
              : "text-secondary-foreground hover:bg-accent",
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
          {t(`mode.${mode}`)}
        </Link>
      ))}
    </nav>
  );
}
