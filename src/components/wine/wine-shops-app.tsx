"use client";

import { ChevronRightIcon, ExternalLinkIcon, LinkIcon, StoreIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { UpdateWineShopDocument } from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { WINE_LIMITS } from "@/wines/wine-model";

import { PageBody, PageHeader } from "../page-layout";
import { useWineCollection, useWineMutation } from "./wine-data";
import { FormError, FormField } from "./wine-parts";
import {
  buyAgainFilters,
  filterWines,
  NO_WINE_FILTERS,
  wineHref,
  type WineShop,
} from "./wine-state";

/** The Shops. Each one opens All Wines at the Favorites to buy there again. */
export function WineShopsApp() {
  const { t } = useTranslation("wine");
  const { errorMessage } = useServerMessage();
  const { data, error, isPending } = useWineCollection();
  const [editing, setEditing] = useState<WineShop | null>(null);

  return (
    <>
      <PageHeader title={t("shops.title")} />
      <PageBody className="gap-3 pt-1 pb-10">
        {error ? (
          <FormError>{errorMessage(error)}</FormError>
        ) : isPending ? (
          <Spinner className="mx-auto my-16 size-6 text-muted-foreground" />
        ) : data.shops.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl bg-secondary px-6 py-12 text-center">
            <StoreIcon aria-hidden="true" className="size-8 text-muted-foreground" />
            <h2 className="font-heading text-xl font-semibold">{t("shops.emptyTitle")}</h2>
            <p className="max-w-sm text-sm text-pretty text-muted-foreground">
              {t("shops.emptyBody")}
            </p>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{t("shops.intro")}</p>
            <ul className="grid gap-2 md:grid-cols-2">
              {data.shops.map((shop) => {
                const again = buyAgainFilters(shop.id);
                const base = { ...NO_WINE_FILTERS, text: "", sort: "recent" as const };
                const count = filterWines(data.wines, { ...base, ...again }).length;

                return (
                  <li
                    key={shop.id}
                    className="flex items-center gap-1 rounded-2xl bg-card pr-1.5 shadow-card"
                  >
                    <Link
                      href={wineHref("/wine/all", count > 0 ? again : { shops: again.shops })}
                      className="flex min-h-18 min-w-0 flex-1 items-center gap-3 rounded-2xl py-3 pl-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <StoreIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-semibold">{shop.name}</span>
                        <span className="text-sm text-muted-foreground">
                          {count > 0 ? t("shops.buyAgain", { count }) : t("shops.nothingToBuy")}
                        </span>
                      </span>
                      <ChevronRightIcon
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                    </Link>
                    {shop.url ? (
                      <a
                        href={shop.url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={t("shops.visit", { name: shop.name })}
                        className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                      >
                        <ExternalLinkIcon aria-hidden="true" className="size-5" />
                      </a>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="icon-touch"
                      aria-label={t("shops.editLink", { name: shop.name })}
                      onClick={() => setEditing(shop)}
                    >
                      <LinkIcon aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </PageBody>
      <Sheet open={editing !== null} onOpenChange={(open) => (open ? undefined : setEditing(null))}>
        <SheetContent
          side="bottom"
          className="mx-auto w-full max-w-xl gap-0 rounded-t-3xl border-0 bg-background px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:bottom-6 sm:rounded-3xl"
        >
          {editing ? (
            <ShopLinkForm key={editing.id} shop={editing} onDone={() => setEditing(null)} />
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

function ShopLinkForm({ shop, onDone }: { shop: WineShop; onDone: () => void }) {
  const { t } = useTranslation("wine");
  const { errorMessage } = useServerMessage();
  const [url, setUrl] = useState(shop.url ?? "");
  const update = useWineMutation(UpdateWineShopDocument);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        update.mutate({ shopId: shop.id, url: url.trim() || null }, { onSuccess: onDone });
      }}
    >
      <SheetHeader className="px-0 pt-5 pr-10 pb-0">
        <SheetTitle className="text-xl font-semibold">{shop.name}</SheetTitle>
        <SheetDescription>{t("shops.linkHint")}</SheetDescription>
      </SheetHeader>
      <FormField label={t("shops.link")}>
        <Input
          className="bg-card md:h-11"
          inputMode="url"
          autoCapitalize="none"
          value={url}
          maxLength={WINE_LIMITS.url}
          onChange={(event) => setUrl(event.target.value)}
        />
      </FormField>
      <FormError>{update.error ? errorMessage(update.error) : null}</FormError>
      <Button type="submit" size="xl" disabled={update.isPending}>
        {t("actions.save", { ns: "common" })}
      </Button>
    </form>
  );
}
