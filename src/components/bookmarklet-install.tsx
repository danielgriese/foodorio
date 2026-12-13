"use client";

import { BookmarkPlusIcon, CopyIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button, buttonVariants } from "@/components/ui/button";
import { bookmarkletHref } from "@/capture/bookmarklet";
import { cn } from "@/lib/utils";

/**
 * Install help for the "Capture this page" bookmarklet: drag it to the
 * bookmarks bar on a computer, or copy it into a bookmark on a phone.
 */
export function BookmarkletInstall({
  className,
  inline = false,
}: {
  className?: string;
  /** Show the help directly, under the caller's own heading. */
  inline?: boolean;
}) {
  const { t } = useTranslation("capture");
  const link = useRef<HTMLAnchorElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // React refuses javascript: URLs in props, so set the attribute directly.
    link.current?.setAttribute("href", bookmarkletHref(window.location.origin));
  }, []);

  const body = (
    <div className={cn("flex flex-col gap-3", !inline && "mt-3")}>
      <p className="text-muted-foreground">{t("bookmarklet.intro")}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          ref={link}
          className={cn(buttonVariants({ variant: "outline", size: "touch" }), "cursor-grab bg-card")}
          onClick={(event) => event.preventDefault()}
          draggable
        >
          <BookmarkPlusIcon data-icon="inline-start" aria-hidden="true" />
          {t("bookmarklet.name")}
        </a>
        <Button
          type="button"
          variant="ghost"
          size="touch"
          onClick={async () => {
            await navigator.clipboard.writeText(bookmarkletHref(window.location.origin));
            setCopied(true);
          }}
        >
          <CopyIcon data-icon="inline-start" aria-hidden="true" />
          {copied ? t("actions.copied", { ns: "common" }) : t("bookmarklet.copy")}
        </Button>
      </div>
      <ol className="flex list-decimal flex-col gap-1 pl-5 text-muted-foreground">
        <li>{t("bookmarklet.stepComputer")}</li>
        <li>{t("bookmarklet.stepPhone")}</li>
        <li>{t("bookmarklet.stepUse")}</li>
      </ol>
    </div>
  );

  if (inline) {
    return (
      <div className={cn("text-sm", className)} data-testid="bookmarklet-install">
        {body}
      </div>
    );
  }

  return (
    <details
      className={cn("group rounded-2xl bg-secondary/70 px-4 py-3 text-sm", className)}
      data-testid="bookmarklet-install"
    >
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
        <BookmarkPlusIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
        {t("bookmarklet.summary")}
      </summary>
      {body}
    </details>
  );
}
