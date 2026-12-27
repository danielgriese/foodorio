"use client";

import {
  BookOpenIcon,
  CalendarDaysIcon,
  GrapeIcon,
  HomeIcon,
  InboxIcon,
  KeyRoundIcon,
  PlusIcon,
  StoreIcon,
  UsersIcon,
  WineIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";

import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

import { AccessLinkForm } from "./access-link-form";
import { usePendingCaptures } from "./capture-drafts-data";
import { useMe } from "./app-data";
import { CaptureSheetProvider, useCaptureSheet } from "./capture-sheet";
import { Logo } from "./logo";
import { type AppMode, ModeSwitch, useAppMode, useRememberedMode } from "./wine/wine-mode";

type NavKey =
  | "home"
  | "library"
  | "plan"
  | "captures"
  | "household"
  | "cellar"
  | "allWines"
  | "shops";

type NavItem = {
  href: string;
  /** The key of the labels in the `nav` texts (`items.*`, `tabs.*`). */
  key: NavKey;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
};

const HOUSEHOLD: NavItem = {
  href: "/household",
  key: "household",
  icon: UsersIcon,
  match: (path) => path.startsWith("/household"),
};

const RECIPE_ITEMS: NavItem[] = [
  { href: "/", key: "home", icon: HomeIcon, match: (path) => path === "/" || path.startsWith("/picks") },
  {
    href: "/library",
    key: "library",
    icon: BookOpenIcon,
    match: (path) =>
      path.startsWith("/library") || (path.startsWith("/recipes") && path !== "/recipes/new"),
  },
  {
    href: "/plan",
    key: "plan",
    icon: CalendarDaysIcon,
    match: (path) => path.startsWith("/plan"),
  },
  {
    href: "/captures",
    key: "captures",
    icon: InboxIcon,
    // Writing a recipe is one of the Capture ways in.
    match: (path) => path.startsWith("/captures") || path === "/recipes/new",
  },
];

const WINE_ITEMS: NavItem[] = [
  { href: "/wine", key: "cellar", icon: WineIcon, match: (path) => path === "/wine" },
  {
    href: "/wine/all",
    key: "allWines",
    icon: GrapeIcon,
    match: (path) => path.startsWith("/wine/all"),
  },
  {
    href: "/wine/shops",
    key: "shops",
    icon: StoreIcon,
    match: (path) => path.startsWith("/wine/shops"),
  },
];

const NAV_ITEMS: Record<AppMode, NavItem[]> = { recipes: RECIPE_ITEMS, wine: WINE_ITEMS };

/** The "+" of a mode: a Recipe Capture sheet, or the Wine Capture screen. */
function useAdd(): { mode: AppMode; label: string; add: () => void } {
  const { t } = useTranslation("nav");
  const mode = useAppMode();
  const router = useRouter();
  const { open } = useCaptureSheet();

  return mode === "wine"
    ? { mode, label: t("captureWine"), add: () => router.push("/wine/add") }
    : { mode, label: t("captureRecipe"), add: open };
}

function usePendingCount(): number {
  const { data } = usePendingCaptures();
  return data?.CaptureDrafts?.docs.length ?? 0;
}

function CountBadge({ count, className }: { count: number; className?: string }) {
  const { t } = useTranslation("nav");

  if (count === 0) {
    return null;
  }

  return (
    <span
      className={cn(
        "flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums",
        className,
      )}
    >
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{t("pendingDrafts", { count })}</span>
    </span>
  );
}

function SideNav({ pathname }: { pathname: string }) {
  const { t } = useTranslation("nav");
  const pending = usePendingCount();
  const { mode, label, add } = useAdd();
  const { data } = useMe();
  const member = data?.meProductAccess?.user?.membership;

  return (
    <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r bg-sidebar px-4 py-6 lg:flex">
      <Link href="/" className="flex items-center gap-2.5 px-2" aria-label={t("homeLink")}>
        <Logo className="size-9" />
        <span className="font-heading text-2xl font-semibold tracking-tight">Foodorio</span>
      </Link>
      <ModeSwitch className="-mb-2" />
      <button
        type="button"
        onClick={add}
        className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[15px] font-semibold text-primary-foreground shadow-raised transition-colors hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <PlusIcon aria-hidden="true" className="size-5" />
        {label}
      </button>
      <nav aria-label={t("main")} className="flex flex-col gap-1">
        {[...NAV_ITEMS[mode], HOUSEHOLD].map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-foreground",
                active && "bg-sidebar-accent text-sidebar-accent-foreground",
              )}
              data-testid={item.href === "/captures" ? "pending-captures" : undefined}
            >
              <Icon aria-hidden="true" className="size-5" />
              <span className="flex-1">{t(`items.${item.key}`)}</span>
              {item.href === "/captures" ? <CountBadge count={pending} /> : null}
            </Link>
          );
        })}
      </nav>
      {member ? (
        <Link
          href="/household"
          className="mt-auto flex items-center gap-3 rounded-xl px-2 py-2 text-sm hover:bg-sidebar-accent/60"
        >
          <MemberAvatar name={member.displayName} />
          <span className="flex flex-col">
            <span className="font-medium" data-testid="active-membership">
              {member.displayName}
            </span>
            <span className="text-xs text-muted-foreground">{t("householdMember")}</span>
          </span>
        </Link>
      ) : null}
    </aside>
  );
}

export function MemberAvatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full bg-accent font-heading text-base font-semibold text-accent-foreground",
        className,
      )}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function BottomTabBar({ pathname }: { pathname: string }) {
  const { t } = useTranslation("nav");
  const pending = usePendingCount();
  const { mode, label, add } = useAdd();
  // Household is not a tab on phones: Home links to it from the avatar.
  const items = NAV_ITEMS[mode];

  const tab = (item: NavItem) => {
    const active = item.match(pathname);
    const Icon = item.icon;

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors",
          active && "text-foreground",
        )}
        data-testid={item.href === "/captures" ? "pending-captures" : undefined}
      >
        <span
          className={cn(
            "relative flex h-7 w-12 items-center justify-center rounded-full transition-colors",
            active && "bg-accent text-accent-foreground",
          )}
        >
          <Icon aria-hidden="true" className="size-[22px]" strokeWidth={active ? 2.25 : 1.75} />
          {item.href === "/captures" ? (
            <CountBadge count={pending} className="absolute -top-1.5 right-0.5 h-4 min-w-4 px-1" />
          ) : null}
        </span>
        {t(`tabs.${item.key}`)}
      </Link>
    );
  };

  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/92 pb-safe shadow-bar backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto flex max-w-xl items-stretch px-1">
        {/* Equal sides keep the "+" in the middle, with any number of tabs. */}
        <div className="flex flex-2">{items.slice(0, 2).map(tab)}</div>
        <div className="flex flex-1 items-start justify-center">
          <button
            type="button"
            onClick={add}
            aria-label={label}
            className="-mt-5 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-raised ring-4 ring-background transition-transform active:scale-95 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            <PlusIcon aria-hidden="true" className="size-7" strokeWidth={2.25} />
          </button>
        </div>
        <div className="flex flex-2">{items.slice(2).map(tab)}</div>
      </div>
    </nav>
  );
}

function AccessNeeded({ message }: { message?: string }) {
  const { t } = useTranslation("nav");

  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center p-6">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <Logo className="size-16" />
        <h1 className="font-heading text-3xl font-semibold">{t("access.welcome")}</h1>
        <p className="text-muted-foreground">
          {message ?? t("access.intro")}
        </p>
        <span className="flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-sm text-muted-foreground">
          <KeyRoundIcon aria-hidden="true" className="size-4" />
          {t("access.private")}
        </span>
        <AccessLinkForm />
      </div>
    </main>
  );
}

/** Screens where a sticky action bar replaces the mobile tab bar. */
function hidesTabBar(pathname: string): boolean {
  return /^\/recipes\/\d+(?:\/edit)?\/?$/.test(pathname) || pathname === "/wine/add";
}

function ShellFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data, error, isPending } = useMe();
  const membership = data?.meProductAccess?.user?.membership;
  useRememberedMode();

  if (isPending) {
    return (
      <main className="flex min-h-dvh flex-1 items-center justify-center" aria-busy="true">
        <Spinner className="size-6 text-muted-foreground" />
      </main>
    );
  }

  if (error || !membership?.household) {
    // Signed out is the normal reason for an error here: no raw GraphQL dump.
    return <AccessNeeded />;
  }

  return (
    <div className="flex min-h-dvh flex-1 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <span
        hidden
        data-household-id={membership.household.id}
        data-testid="active-household"
      />
      <SideNav pathname={pathname} />
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          hidesTabBar(pathname)
            ? "pb-0"
            : "pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0",
        )}
      >
        {children}
      </div>
      {hidesTabBar(pathname) ? null : <BottomTabBar pathname={pathname} />}
    </div>
  );
}

/**
 * App chrome for every member screen: a left sidebar on desktop, a bottom
 * tab bar with a centre Capture button on mobile, and the Capture sheet.
 * Without a valid access link it shows the access screen instead.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <CaptureSheetProvider>
      <ShellFrame>{children}</ShellFrame>
    </CaptureSheetProvider>
  );
}
