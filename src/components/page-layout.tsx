import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

/** Page gutters and width shared by every screen. */
export const PAGE_X = "px-4 sm:px-6 lg:px-10";
export const PAGE_WIDTH = "mx-auto w-full max-w-7xl";
/** Room for the sticky bar of the Recipe page above a section it jumps to. */
export const BELOW_BAR = "scroll-mt-[calc(4.25rem+env(safe-area-inset-top))]";

/**
 * Sticky page header: compact on mobile, roomier on desktop. `leading`
 * sits before the title (logo or back button); `actions` sit after it.
 */
export function PageHeader({
  title,
  eyebrow,
  leading,
  actions,
  className,
  roomy = false,
  children,
}: {
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  leading?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  /** More air above the title, for a page that opens with it, like Home. */
  roomy?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b border-transparent bg-background/90 pt-safe backdrop-blur-xl",
        className,
      )}
    >
      <div
        className={cn(
          PAGE_WIDTH,
          PAGE_X,
          "flex min-h-14 items-center gap-3 py-2 lg:min-h-20 lg:py-4",
          roomy && "pt-5 lg:pt-8",
        )}
      >
        {leading}
        <div className="flex min-w-0 flex-1 flex-col">
          {eyebrow ? (
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="truncate font-heading text-[clamp(1.25rem,6.2vw,1.625rem)] leading-8 font-semibold tracking-tight lg:text-4xl lg:leading-tight">
            {title}
          </h1>
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
      {children}
    </header>
  );
}

export function PageBody({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <main className={cn(PAGE_WIDTH, PAGE_X, "flex flex-1 flex-col", className)}>{children}</main>;
}

/** Text link back to the parent screen, with a 44px touch target. */
export function BackLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "-ml-0.5 flex min-h-11 w-fit items-center gap-1 rounded-lg text-sm font-medium text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <ArrowLeftIcon aria-hidden="true" className="size-4" />
      {children}
    </Link>
  );
}
