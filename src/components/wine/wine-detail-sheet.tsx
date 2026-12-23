"use client";

import {
  ArrowLeftIcon,
  ExternalLinkIcon,
  GitMergeIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  WineIcon,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  AddWineNoteDocument,
  AddWinePurchaseDocument,
  DeleteWineDocument,
  DeleteWineNoteDocument,
  DeleteWinePurchaseDocument,
  MergeWinesDocument,
  SetWineJudgmentDocument,
  UpdateWineDocument,
  UpdateWinePurchaseDocument,
} from "@/graphql/generated/graphql";
import { useEnumLabel } from "@/i18n/enum-labels";
import { formatDate, formatNumber, useUiLanguage } from "@/i18n/format";
import { useServerMessage } from "@/i18n/use-server-message";
import {
  likelyWines,
  outsideSearches,
  type WineEstimateField,
  wineTitle,
} from "@/wines/wine-model";

import { useTakeOut } from "./take-out";
import { useWineMutation } from "./wine-data";
import {
  toWineDraft,
  toWineInput,
  WineFields,
  WineNoteForm,
  WinePurchaseForm,
} from "./wine-forms";
import {
  EstimateMark,
  FormError,
  JudgmentControl,
  PRICE_FORMAT,
  StyleDot,
  useCountryName,
  useVintageLabel,
  WineImage,
} from "./wine-parts";
import { cellarCount, cellarVintages, lastPurchase, type Wine, type WineShop } from "./wine-state";

type View =
  | { name: "detail" }
  | { name: "purchase"; purchase: Wine["purchases"][number] | null }
  | { name: "note" }
  | { name: "edit" }
  | { name: "merge" };
type Deletion =
  | { kind: "wine" }
  | { kind: "purchase"; id: number }
  | { kind: "note"; id: number };

/** The Wine page, as a tall sheet over the list. Open while `wine` is set. */
export function WineDetailSheet({
  wine,
  wines,
  shops,
  onClose,
  onOpenWine,
}: {
  wine: Wine | null;
  wines: Wine[];
  shops: WineShop[];
  onClose: () => void;
  onOpenWine: (id: number) => void;
}) {
  return (
    <Sheet open={wine !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent
        side="bottom"
        className="gap-0 overflow-y-auto overscroll-contain rounded-t-3xl border-0 bg-background p-0 data-[side=bottom]:h-[92dvh] sm:mx-auto sm:w-full sm:max-w-xl"
        data-testid="wine-detail"
      >
        {wine ? (
          <WineDetail
            key={wine.id}
            wine={wine}
            wines={wines}
            shops={shops}
            onClose={onClose}
            onOpenWine={onOpenWine}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function Heading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <h3 className="font-heading text-lg font-semibold">{title}</h3>
      {children}
    </div>
  );
}

function WineDetail({
  wine,
  wines,
  shops,
  onClose,
  onOpenWine,
}: {
  wine: Wine;
  wines: Wine[];
  shops: WineShop[];
  onClose: () => void;
  onOpenWine: (id: number) => void;
}) {
  const { t } = useTranslation("wine");
  const label = useEnumLabel();
  const language = useUiLanguage();
  const countryName = useCountryName();
  const vintageLabel = useVintageLabel();
  const { errorMessage } = useServerMessage();
  const [view, setView] = useState<View>({ name: "detail" });
  const [draft, setDraft] = useState(() => toWineDraft(wine));
  const [deletion, setDeletion] = useState<Deletion | null>(null);
  const takeOut = useTakeOut();
  const judge = useWineMutation(SetWineJudgmentDocument);
  const update = useWineMutation(UpdateWineDocument);
  const addPurchase = useWineMutation(AddWinePurchaseDocument);
  const updatePurchase = useWineMutation(UpdateWinePurchaseDocument);
  const deletePurchase = useWineMutation(DeleteWinePurchaseDocument);
  const addNote = useWineMutation(AddWineNoteDocument);
  const deleteNote = useWineMutation(DeleteWineNoteDocument);
  const merge = useWineMutation(MergeWinesDocument);
  const deleteWine = useWineMutation(DeleteWineDocument);
  const wineId = wine.id;
  const toDetail = () => setView({ name: "detail" });
  const text = (error: unknown) => (error ? errorMessage(error) : null);
  const save = t("actions.save", { ns: "common" });

  if (view.name !== "detail") {
    const titles = {
      purchase: view.name === "purchase" && view.purchase ? t("purchase.edit") : t("purchase.add"),
      note: t("note.add"),
      edit: t("edit"),
      merge: t("merge.title"),
    };

    return (
      <div className="flex flex-col gap-4 px-5 pt-3 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <div className="-ml-2 flex items-center gap-1 pr-10">
          <Button
            variant="ghost"
            size="icon-touch"
            aria-label={t("actions.back", { ns: "common" })}
            onClick={toDetail}
          >
            <ArrowLeftIcon aria-hidden="true" />
          </Button>
          <SheetTitle className="text-xl font-semibold">{titles[view.name]}</SheetTitle>
        </div>
        {view.name === "purchase" ? (
          <PurchaseView
            wine={wine}
            shops={shops}
            purchase={view.purchase}
            busy={addPurchase.isPending || updatePurchase.isPending}
            error={text(addPurchase.error ?? updatePurchase.error)}
            onSubmit={(purchase) =>
              view.purchase
                ? updatePurchase.mutate(
                    { purchaseId: view.purchase.id, purchase },
                    { onSuccess: toDetail },
                  )
                : addPurchase.mutate({ wineId, purchase }, { onSuccess: toDetail })
            }
          />
        ) : null}
        {view.name === "note" ? (
          <WineNoteForm
            needsText
            submitLabel={save}
            busy={addNote.isPending}
            error={text(addNote.error)}
            onSubmit={(note) => addNote.mutate({ wineId, note }, { onSuccess: toDetail })}
          />
        ) : null}
        {view.name === "edit" ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              update.mutate({ wineId, wine: toWineInput(draft) }, { onSuccess: toDetail });
            }}
          >
            <WineFields value={draft} onChange={setDraft} />
            <FormError>{text(update.error)}</FormError>
            <Button type="submit" size="xl" disabled={!draft.producer.trim() || update.isPending}>
              {save}
            </Button>
          </form>
        ) : null}
        {view.name === "merge" ? (
          <MergeView
            wine={wine}
            wines={wines}
            busy={merge.isPending}
            error={text(merge.error)}
            onMerge={(into) =>
              merge.mutate({ fromId: wineId, intoId: into.id }, { onSuccess: () => onOpenWine(into.id) })
            }
          />
        ) : null}
      </div>
    );
  }

  const estimate = (field: WineEstimateField) =>
    wine.estimates.includes(field) ? <EstimateMark /> : null;
  const vintages = cellarVintages(wine);
  const searches = outsideSearches(wine);
  const about = [
    [
      "grapes",
      wine.grapes
        .map((grape) =>
          grape.share
            ? `${grape.name} ${formatNumber(grape.share, language, { maximumFractionDigits: 1 })} %`
            : grape.name,
        )
        .join(", "),
    ],
    ["region", wine.region],
    ["appellation", wine.appellation],
    ["country", wine.country ? countryName(wine.country) : null],
  ] as const;

  return (
    <div className="flex flex-col gap-6 px-5 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <div className="flex gap-4 pr-8">
        <WineImage wine={wine} large className="w-28 self-start rounded-xl" />
        <div className="flex min-w-0 flex-col gap-1">
          <SheetTitle className="font-heading text-2xl leading-tight font-semibold tracking-tight text-balance">
            {wine.producer}
          </SheetTitle>
          {wine.name ? <p className="text-base text-muted-foreground">{wine.name}</p> : null}
          {wine.style ? (
            <p className="flex items-center gap-1.5">
              <StyleDot style={wine.style} />
              <span>
                {label("wineStyle", wine.style)}
                {estimate("style")}
              </span>
            </p>
          ) : null}
          <Button
            variant="ghost"
            size="touch"
            className="-ml-4 self-start text-primary"
            onClick={() => {
              update.reset();
              setDraft(toWineDraft(wine));
              setView({ name: "edit" });
            }}
          >
            <PencilIcon data-icon="inline-start" aria-hidden="true" />
            {t("actions.edit", { ns: "common" })}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <JudgmentControl
          value={judge.isPending ? (judge.variables?.judgment ?? wine.judgment) : wine.judgment}
          disabled={judge.isPending}
          onChange={(judgment) => judge.mutate({ wineId, judgment })}
        />
        <FormError>{text(judge.error)}</FormError>
      </div>

      <section className="flex flex-col gap-2">
        <Heading title={t("cellar.title")}>
          <span className="text-sm text-muted-foreground tabular-nums">
            {t("bottles", { count: cellarCount(wine) })}
          </span>
        </Heading>
        {vintages.length > 0 ? (
          <ul className="flex flex-col divide-y rounded-2xl border bg-card">
            {vintages.map(({ vintage, count }) => (
              <li key={vintage ?? "none"} className="flex items-center gap-3 py-1.5 pr-1.5 pl-4">
                <span className="flex-1 font-medium tabular-nums">{vintageLabel(vintage)}</span>
                <span className="text-muted-foreground tabular-nums">{t("times", { count })}</span>
                <Button
                  variant="outline"
                  size="touch"
                  onClick={() => takeOut.start(wine, vintage)}
                >
                  <WineIcon data-icon="inline-start" aria-hidden="true" />
                  {t("takeOut.action")}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{t("cellar.noBottles")}</p>
        )}
        <Button
          variant="secondary"
          size="touch"
          className="self-start"
          onClick={() => {
            addPurchase.reset();
            updatePurchase.reset();
            setView({ name: "purchase", purchase: null });
          }}
        >
          <PlusIcon data-icon="inline-start" aria-hidden="true" />
          {t("purchase.add")}
        </Button>
      </section>

      <section className="flex flex-col gap-2">
        <Heading title={t("about")} />
        <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2">
          {about.map(([field, value]) => (
            <div key={field} className="contents">
              <dt className="text-muted-foreground">{t(`fields.${field}`)}</dt>
              <dd>
                {value || <span className="text-muted-foreground">{t("unknown")}</span>}
                {value ? estimate(field) : null}
              </dd>
            </div>
          ))}
        </dl>
        <p className="flex flex-wrap gap-x-5 text-sm font-medium text-primary">
          {(
            [
              ["Vivino", searches.vivino],
              ["Wine-Searcher", searches.wineSearcher],
            ] as const
          ).map(([site, href]) => (
            <a
              key={site}
              href={href}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-11 items-center gap-1.5 hover:underline"
            >
              {t("searchOn", { site })}
              <ExternalLinkIcon aria-hidden="true" className="size-4" />
            </a>
          ))}
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <Heading title={t("purchase.title")} />
        {wine.purchases.length > 0 ? (
          <ul className="flex flex-col divide-y rounded-2xl border bg-card">
            {[...wine.purchases].reverse().map((purchase) => {
              const shop = shops.find(({ id }) => id === purchase.shopId);
              return (
                <li key={purchase.id} className="flex items-center gap-1 py-2 pr-1.5 pl-4">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{shop?.name ?? t("purchase.noShop")}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {[
                        t("bottles", { count: purchase.count }),
                        purchase.vintage,
                        purchase.pricePerBottle == null
                          ? null
                          : t("purchase.each", {
                              price: formatNumber(purchase.pricePerBottle, language, PRICE_FORMAT),
                            }),
                        purchase.purchasedOn
                          ? formatDate(purchase.purchasedOn, language, {
                              dateStyle: "medium",
                              timeZone: "UTC",
                            })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-touch"
                    aria-label={t("purchase.edit")}
                    onClick={() => {
                      addPurchase.reset();
                      updatePurchase.reset();
                      setView({ name: "purchase", purchase });
                    }}
                  >
                    <PencilIcon aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-touch"
                    aria-label={t("purchase.delete")}
                    onClick={() => setDeletion({ kind: "purchase", id: purchase.id })}
                  >
                    <Trash2Icon aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted-foreground">{t("purchase.none")}</p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <Heading title={t("note.title")}>
          <Button
            variant="ghost"
            size="touch"
            className="-mr-3 text-primary"
            onClick={() => {
              addNote.reset();
              setView({ name: "note" });
            }}
          >
            <PlusIcon data-icon="inline-start" aria-hidden="true" />
            {t("note.add")}
          </Button>
        </Heading>
        {[...wine.notes].reverse().map((note) => (
          <div key={note.id} className="flex gap-1 rounded-2xl bg-secondary p-3 pl-4">
            <div className="min-w-0 flex-1">
              {note.text ? <p className="whitespace-pre-line">{note.text}</p> : null}
              <p className="mt-1 text-xs text-muted-foreground">
                {[
                  note.author ?? t("formerMember", { ns: "common" }),
                  note.notedOn
                    ? formatDate(note.notedOn, language, { dateStyle: "medium", timeZone: "UTC" })
                    : null,
                  note.vintage,
                  note.place,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {note.mine ? (
              <Button
                variant="ghost"
                size="icon-touch"
                className="-my-1"
                aria-label={t("note.delete")}
                onClick={() => setDeletion({ kind: "note", id: note.id })}
              >
                <Trash2Icon aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        ))}
        {wine.notes.length === 0 ? (
          <p className="text-muted-foreground">{t("note.none")}</p>
        ) : null}
      </section>

      {wine.backImageUrl ? (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-primary">
            {t("backLabel")}
          </summary>
          {/* eslint-disable-next-line @next/next/no-img-element -- its size is not known here */}
          <img src={wine.backImageUrl} alt={t("backLabel")} className="mt-2 w-full rounded-2xl" />
        </details>
      ) : null}

      <div className="flex flex-wrap gap-2 border-t pt-4">
        {wines.length > 1 ? (
          <Button
            variant="ghost"
            size="touch"
            onClick={() => {
              merge.reset();
              setView({ name: "merge" });
            }}
          >
            <GitMergeIcon data-icon="inline-start" aria-hidden="true" />
            {t("merge.action")}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="touch"
          className="text-destructive"
          onClick={() => setDeletion({ kind: "wine" })}
        >
          <Trash2Icon data-icon="inline-start" aria-hidden="true" />
          {t("delete.wine")}
        </Button>
      </div>
      <FormError>{text(deleteWine.error ?? deletePurchase.error ?? deleteNote.error)}</FormError>

      {takeOut.sheet}
      <AlertDialog
        open={deletion !== null}
        onOpenChange={(open) => (open ? undefined : setDeletion(null))}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(`delete.${deletion?.kind ?? "wine"}Title`)}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(`delete.${deletion?.kind ?? "wine"}Body`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel size="touch">
              {t("actions.cancel", { ns: "common" })}
            </AlertDialogCancel>
            <AlertDialogAction
              size="touch"
              variant="destructive"
              onClick={() => {
                if (deletion?.kind === "wine") {
                  deleteWine.mutate({ wineId }, { onSuccess: onClose });
                } else if (deletion?.kind === "purchase") {
                  deletePurchase.mutate({ purchaseId: deletion.id });
                } else if (deletion?.kind === "note") {
                  deleteNote.mutate({ noteId: deletion.id });
                }
                setDeletion(null);
              }}
            >
              {t("actions.delete", { ns: "common" })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function PurchaseView({
  wine,
  shops,
  purchase,
  ...form
}: {
  wine: Wine;
  shops: WineShop[];
  purchase: Wine["purchases"][number] | null;
} & Pick<React.ComponentProps<typeof WinePurchaseForm>, "busy" | "error" | "onSubmit">) {
  const { t } = useTranslation("wine");
  const shopName = (id: number | null | undefined) => shops.find((shop) => shop.id === id)?.name;
  const last = lastPurchase(wine);

  return (
    <WinePurchaseForm
      {...form}
      shops={shops}
      submitLabel={t("actions.save", { ns: "common" })}
      initial={
        purchase
          ? {
              count: purchase.count,
              vintage: purchase.vintage,
              shopName: shopName(purchase.shopId),
              pricePerBottle: purchase.pricePerBottle,
              purchasedOn: purchase.purchasedOn ?? null,
            }
          : // Most Wines are bought again where they were bought last.
            { shopName: shopName(last?.shopId) }
      }
    />
  );
}

/** Picks the Wine to keep, the likeliest first, and asks before it merges. */
function MergeView({
  wine,
  wines,
  busy,
  error,
  onMerge,
}: {
  wine: Wine;
  wines: Wine[];
  busy: boolean;
  error?: string | null;
  onMerge: (into: Wine) => void;
}) {
  const { t } = useTranslation("wine");
  const [into, setInto] = useState<Wine | null>(null);
  const others = wines.filter((other) => other.id !== wine.id);
  const likely = likelyWines(wine, others);
  const rest = others
    .filter((other) => !likely.includes(other))
    .sort((a, b) => a.producer.localeCompare(b.producer));

  if (into) {
    return (
      <div className="flex flex-col gap-4">
        <p>{t("merge.explain", { from: wineTitle(wine), into: wineTitle(into) })}</p>
        <FormError>{error}</FormError>
        <Button size="xl" disabled={busy} onClick={() => onMerge(into)}>
          {t("merge.confirm")}
        </Button>
        <Button variant="ghost" size="xl" disabled={busy} onClick={() => setInto(null)}>
          {t("merge.another")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground">{t("merge.pick", { name: wineTitle(wine) })}</p>
      <ul className="flex flex-col divide-y rounded-2xl border bg-card">
        {[...likely, ...rest].map((other) => (
          <li key={other.id}>
            <button
              type="button"
              onClick={() => setInto(other)}
              className="flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left hover:bg-accent/60"
            >
              <WineImage wine={other} className="w-9 rounded-md" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{other.producer}</span>
                {other.name ? (
                  <span className="block truncate text-muted-foreground">{other.name}</span>
                ) : null}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
