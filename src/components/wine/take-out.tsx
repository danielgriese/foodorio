"use client";

import { Undo2Icon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  AddWineNoteDocument,
  PutBottleBackDocument,
  SetWineJudgmentDocument,
  TakeOutBottleDocument,
} from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { WINE_LIMITS, wineTitle } from "@/wines/wine-model";

import { localToday } from "../meal-plan";
import { useWineMutation } from "./wine-data";
import { FormError, FormField, JudgmentControl, useVintageLabel } from "./wine-parts";
import { cellarVintages, type Wine } from "./wine-state";

type Flow =
  | { step: "vintage"; wine: Wine }
  | { step: "taking"; wine: Wine; vintage: number | null }
  | { step: "after"; wine: Wine; vintage: number | null; bottleId: number };

/**
 * "Take out": one tap takes a Bottle out of the Cellar. Only a Wine with
 * several vintages asks which one. Then the sheet offers "Undo" and an
 * optional "How was it?". Render `sheet` once and call `start`.
 */
export function useTakeOut() {
  const [flow, setFlow] = useState<Flow | null>(null);
  const take = useWineMutation(TakeOutBottleDocument);

  const start = (wine: Wine, vintage?: number | null) => {
    const vintages = cellarVintages(wine);
    take.reset();

    if (vintage === undefined && vintages.length > 1) {
      setFlow({ step: "vintage", wine });
      return;
    }
    const taken = vintage === undefined ? (vintages[0]?.vintage ?? null) : vintage;
    setFlow({ step: "taking", wine, vintage: taken });
    take.mutate(
      { wineId: wine.id, vintage: taken, takenOutOn: localToday() },
      {
        onSuccess: ({ takeOutBottle }) =>
          setFlow({ step: "after", wine, vintage: taken, bottleId: takeOutBottle }),
      },
    );
  };

  return {
    start,
    sheet: (
      <TakeOutSheet
        flow={flow}
        error={take.error}
        onPick={start}
        onClose={() => setFlow(null)}
      />
    ),
  };
}

function TakeOutSheet({
  flow,
  error,
  onPick,
  onClose,
}: {
  flow: Flow | null;
  error: unknown;
  onPick: (wine: Wine, vintage: number | null) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("wine");
  const { errorMessage } = useServerMessage();
  const vintageLabel = useVintageLabel();

  return (
    <Sheet open={flow !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92dvh] w-full max-w-xl gap-0 overflow-y-auto rounded-t-3xl border-0 bg-background px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:bottom-6 sm:rounded-3xl"
      >
        {flow ? (
          <>
            <SheetHeader className="px-0 pt-5 pr-10 pb-4">
              <SheetTitle className="text-xl font-semibold">
                {flow.step === "after" ? t("takeOut.done") : t("takeOut.title")}
              </SheetTitle>
              <SheetDescription>
                {wineTitle(flow.wine)}
                {flow.step !== "vintage" && flow.vintage ? ` ${flow.vintage}` : ""}
              </SheetDescription>
            </SheetHeader>
            {flow.step === "vintage" ? (
              <div className="grid gap-2">
                {cellarVintages(flow.wine).map(({ vintage, count }) => (
                  <Button
                    key={vintage ?? "none"}
                    variant="outline"
                    size="xl"
                    className="justify-between bg-card"
                    onClick={() => onPick(flow.wine, vintage)}
                  >
                    {vintageLabel(vintage)}
                    <span className="font-normal text-muted-foreground">
                      {t("bottles", { count })}
                    </span>
                  </Button>
                ))}
              </div>
            ) : flow.step === "taking" ? (
              error ? (
                <FormError>{errorMessage(error)}</FormError>
              ) : (
                <Spinner className="mx-auto my-6 size-6" />
              )
            ) : (
              <AfterTakeOut key={flow.bottleId} flow={flow} onClose={onClose} />
            )}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function AfterTakeOut({
  flow,
  onClose,
}: {
  flow: Extract<Flow, { step: "after" }>;
  onClose: () => void;
}) {
  const { t } = useTranslation("wine");
  const { errorMessage } = useServerMessage();
  const [judgment, setJudgment] = useState(flow.wine.judgment);
  const [text, setText] = useState("");
  const putBack = useWineMutation(PutBottleBackDocument);
  const judge = useWineMutation(SetWineJudgmentDocument);
  const note = useWineMutation(AddWineNoteDocument);
  const busy = putBack.isPending || judge.isPending || note.isPending;
  const changed = judgment !== flow.wine.judgment || Boolean(text.trim());

  async function save() {
    const wineId = flow.wine.id;
    try {
      if (judgment !== flow.wine.judgment) {
        await judge.mutateAsync({ wineId, judgment });
      }
      if (text.trim()) {
        await note.mutateAsync({
          wineId,
          note: { text, vintage: flow.vintage, notedOn: localToday() },
        });
      }
      onClose();
    } catch {
      // The mutation holds the error, shown below.
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Button
        variant="outline"
        size="touch"
        className="self-start bg-card"
        disabled={busy}
        onClick={() => putBack.mutate({ bottleId: flow.bottleId }, { onSuccess: onClose })}
      >
        <Undo2Icon data-icon="inline-start" aria-hidden="true" />
        {t("takeOut.undo")}
      </Button>
      <section className="flex flex-col gap-3 border-t pt-4">
        <h3 className="font-heading text-lg font-semibold">{t("takeOut.howWasIt")}</h3>
        <JudgmentControl value={judgment} onChange={setJudgment} disabled={busy} />
        <FormField label={t("note.text")} hint={t("optional")}>
          <Textarea
            className="min-h-20 bg-card"
            value={text}
            maxLength={WINE_LIMITS.note}
            onChange={(event) => setText(event.target.value)}
          />
        </FormField>
      </section>
      <FormError>
        {putBack.error || judge.error || note.error
          ? errorMessage(putBack.error ?? judge.error ?? note.error)
          : null}
      </FormError>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="ghost" size="xl" disabled={busy} onClick={onClose}>
          {t("skip")}
        </Button>
        <Button size="xl" disabled={busy || !changed} onClick={() => void save()}>
          {t("actions.save", { ns: "common" })}
        </Button>
      </div>
    </div>
  );
}
