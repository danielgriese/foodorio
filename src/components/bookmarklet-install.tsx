"use client";

import { BookmarkPlusIcon, CopyIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { bookmarkletHref } from "@/capture/bookmarklet";
import { cn } from "@/lib/utils";

/**
 * Install help for the "Capture this page" bookmarklet: drag it to the
 * bookmarks bar on a computer, or copy it into a bookmark on a phone.
 */
export function BookmarkletInstall({ className }: { className?: string }) {
  const link = useRef<HTMLAnchorElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // React refuses javascript: URLs in props, so set the attribute directly.
    link.current?.setAttribute("href", bookmarkletHref(window.location.origin));
  }, []);

  return (
    <details className={cn("rounded-lg border p-4 text-sm", className)} data-testid="bookmarklet-install">
      <summary className="cursor-pointer font-medium">
        Site blocks Foodorio? Capture it from your browser
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-muted-foreground">
          Some sites (for example Chefkoch) block Foodorio from reading them, and Cookidoo
          shows full recipes only when you are signed in. The bookmarklet sends the page you
          have open to Foodorio instead.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <a
            ref={link}
            className={cn(buttonVariants({ variant: "outline" }), "min-h-11")}
            onClick={(event) => event.preventDefault()}
            draggable
          >
            <BookmarkPlusIcon data-icon="inline-start" aria-hidden="true" />
            Save to Foodorio
          </a>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            onClick={async () => {
              await navigator.clipboard.writeText(bookmarkletHref(window.location.origin));
              setCopied(true);
            }}
          >
            <CopyIcon data-icon="inline-start" aria-hidden="true" />
            {copied ? "Copied" : "Copy bookmarklet"}
          </Button>
        </div>
        <ol className="list-decimal pl-5 text-muted-foreground">
          <li>Computer: drag &quot;Save to Foodorio&quot; to your bookmarks bar.</li>
          <li>
            iPhone or iPad: tap &quot;Copy bookmarklet&quot;, bookmark any page, edit that
            bookmark, and paste the copied text as its address.
          </li>
          <li>
            On a recipe page, open the bookmark. Foodorio opens: tap &quot;Capture
            recipe&quot;.
          </li>
        </ol>
      </div>
    </details>
  );
}
