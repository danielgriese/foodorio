"use client";

import { AlertTriangleIcon, ChevronRightIcon, InboxIcon } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "react-i18next";

import { Spinner } from "@/components/ui/spinner";
import { useEnumLabel } from "@/i18n/enum-labels";
import { useServerMessage } from "@/i18n/use-server-message";
import { sourcePlatform } from "@/recipes/source-platform";
import { cn } from "@/lib/utils";

import { usePendingCaptures } from "./capture-drafts-data";
import { CaptureEntry } from "./capture-entry";
import { PageBody, PageHeader } from "./page-layout";
import { RecipeImage } from "./recipe-image";

const STATUS = {
  processing: { label: "list.status.processing", className: "bg-secondary text-secondary-foreground" },
  ready: { label: "list.status.ready", className: "bg-success/15 text-success" },
  failed: { label: "list.status.failed", className: "bg-destructive/10 text-destructive" },
} as const;

export function CapturesApp() {
  const { t } = useTranslation("capture");
  const label = useEnumLabel();
  const { errorMessage } = useServerMessage();
  const { data, error, isPending } = usePendingCaptures();
  const drafts = data?.CaptureDrafts?.docs ?? [];

  return (
    <>
      <PageHeader title={t("list.title")} />
      <PageBody className="max-w-3xl gap-8 pt-2 pb-10 lg:mx-0">
        <div className="rounded-3xl bg-secondary p-5">
          <CaptureEntry />
        </div>

        <section className="flex flex-col gap-3" aria-labelledby="drafts-title">
          <h2 id="drafts-title" className="font-heading text-xl font-semibold">
            {t("list.draftsTitle")}
          </h2>
          {error ? <p className="text-sm text-destructive">{errorMessage(error)}</p> : null}
          {isPending ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> {t("list.loading")}
            </div>
          ) : drafts.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed px-6 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                <InboxIcon aria-hidden="true" className="size-6" />
              </span>
              <p className="font-semibold">{t("list.emptyTitle")}</p>
              <p className="max-w-xs text-sm text-muted-foreground">
                {t("list.emptyHint")}
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {drafts.map((draft) => {
                const image =
                  draft.image?.sizes?.card?.url ?? draft.image?.url ?? draft.imageUrl;
                const status = STATUS[draft.status];
                const platform = sourcePlatform(draft.normalizedUrl, null, draft.kind);

                return (
                  <li key={draft.id} data-testid="capture-draft">
                    <Link
                      href={`/captures/${draft.id}`}
                      className="flex items-center gap-4 rounded-2xl bg-card p-2.5 pr-3 shadow-card transition-colors hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <RecipeImage
                        src={image}
                        alt=""
                        seed={draft.id}
                        title={draft.title}
                        sizes="80px"
                        className="size-20 shrink-0 rounded-xl"
                      />
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="line-clamp-2 font-semibold leading-5">
                          {draft.title || draft.sourceUrl}
                        </span>
                        <span className="truncate text-[13px] text-muted-foreground">
                          {label("sourcePlatform", platform.value, platform.label)}
                        </span>
                        <span
                          className={cn(
                            "flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold",
                            status.className,
                          )}
                        >
                          {draft.status === "processing" ? <Spinner className="size-3" /> : null}
                          {draft.status === "failed" ? (
                            <AlertTriangleIcon aria-hidden="true" className="size-3" />
                          ) : null}
                          {t(status.label)}
                        </span>
                      </div>
                      <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </PageBody>
    </>
  );
}
