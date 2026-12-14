"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  CalendarDaysIcon,
  HandIcon,
  PartyPopperIcon,
  Undo2Icon,
  UtensilsIcon,
  XIcon,
} from "lucide-react";
import { useMotionValue } from "motion/react";
import Link from "next/link";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useTranslation } from "react-i18next";

import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  QuickPicksDocument,
  type RecipeCardFieldsFragment,
} from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";

import { useMe } from "./app-data";
import { MATCH_VOTE_COUNT, useSetCookSoonVote } from "./cook-soon";
import { withListTitle } from "./list-title";
import { PlanRecipeButton } from "./meal-plan";
import { PAGE_X, PageHeader } from "./page-layout";
import {
  type DeckCard,
  StackCard,
  type SwipeDirection,
  type TopCardHandle,
  usePreloadImage,
} from "./quick-picks-deck";
import { cardImageUrl } from "./recipe-card";
import { RecipeImage } from "./recipe-image";

const DECK_SIZE = 10;
const NOT_NOW_DAYS = 7;
/** How long "Undo" stays after an answer. */
const UNDO_MS = 6000;
const HINT_KEY = "foodorio:quick-picks:swipe-hint-seen";

/**
 * "Not now" answers stay on this device for a week, so the same card does
 * not come straight back. The Household does not keep them.
 */
function notNowStore(memberId: number | undefined) {
  const key = `foodorio:quick-picks:not-now:${memberId ?? "member"}`;
  const read = (): Record<string, number> => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, number>;
      const cutoff = Date.now() - NOT_NOW_DAYS * 86_400_000;

      return Object.fromEntries(
        Object.entries(stored).filter(([, at]) => typeof at === "number" && at > cutoff),
      );
    } catch {
      return {};
    }
  };

  const write = (value: Record<string, number>) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Without storage the card may come back sooner; nothing else breaks.
    }
  };

  return {
    ids: () => Object.keys(read()).map(Number),
    add: (recipeId: number) => write({ ...read(), [recipeId]: Date.now() }),
    /** Undo of a "Not now": the card may come back in the next round. */
    remove: (recipeId: number) => {
      const rest = read();
      delete rest[recipeId];
      write(rest);
    },
  };
}

/**
 * The one-time swipe hint. It shows until the member answers a first card
 * on this device. The server render counts as "seen", so it never flashes.
 */
const hintListeners = new Set<() => void>();

function useSwipeHint() {
  const seen = useSyncExternalStore(
    (listener) => {
      hintListeners.add(listener);
      return () => hintListeners.delete(listener);
    },
    () => {
      try {
        return localStorage.getItem(HINT_KEY) !== null;
      } catch {
        return true;
      }
    },
    () => true,
  );

  return {
    show: !seen,
    dismiss: () => {
      if (seen) return;
      try {
        localStorage.setItem(HINT_KEY, String(Date.now()));
      } catch {
        // Without storage the hint shows again next time; nothing else breaks.
      }
      hintListeners.forEach((listener) => listener());
    },
  };
}

type Pick = RecipeCardFieldsFragment;

/** The last answer that "Undo" can take back. */
type LastAnswer = { kind: "not-now" | "cook-soon"; recipe: DeckCard; index: number };

function Summary({
  votes,
  matches,
  empty,
  onAgain,
}: {
  votes: number;
  matches: Pick[];
  /** The deck had no cards at all. */
  empty: boolean;
  onAgain: () => void;
}) {
  const { t } = useTranslation("picks");

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-8 text-center">
      <span className="flex size-16 items-center justify-center rounded-3xl bg-accent text-accent-foreground">
        <PartyPopperIcon aria-hidden="true" className="size-8" />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <h2 className="font-heading text-3xl font-semibold tracking-tight">
          {empty
            ? t("summary.nothingLeft")
            : matches.length === 0
              ? t("summary.roundDone")
              : t("summary.matches", { count: matches.length })}
        </h2>
        <p className="text-muted-foreground">
          {empty
            ? t("summary.answeredAll")
            : votes === 0
              ? t("summary.noVotes")
              : t("summary.votes", { count: votes })}
        </p>
      </div>
      {matches.length > 0 ? (
        <ul className="flex w-full max-w-sm flex-col gap-2 text-left">
          {matches.map((recipe) => (
            <li key={recipe.id} className="flex items-center gap-3 rounded-2xl bg-secondary p-2">
              <RecipeImage
                src={cardImageUrl(recipe)}
                alt=""
                seed={recipe.id}
                title={recipe.title}
                hint={recipe.course}
                sizes="48px"
                className="size-12 shrink-0 rounded-xl"
              />
              <Link
                href={`/recipes/${recipe.id}`}
                className="min-w-0 flex-1 truncate text-[15px] font-semibold hover:underline"
              >
                {recipe.title}
              </Link>
              <PlanRecipeButton recipe={recipe} />
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap justify-center gap-2">
        {empty ? null : (
          <Button size="touch" variant="outline" onClick={onAgain}>
            {t("summary.anotherRound")}
          </Button>
        )}
        <Link href="/plan" className={buttonVariants({ size: "touch" })}>
          <CalendarDaysIcon data-icon="inline-start" aria-hidden="true" />
          {t("openMealPlan", { ns: "plan" })}
        </Link>
      </div>
    </div>
  );
}

/**
 * Quick picks: one member answers a short deck, one card at a time, with
 * "Cook soon" or "Not now": a swipe right or left, the two buttons, or the
 * arrow keys. All three run the same answer. The other members' votes come
 * first, so one answer can make a Match.
 */
export function QuickPicksApp() {
  const { t } = useTranslation("picks");
  const { errorMessage } = useServerMessage();
  const { data: me } = useMe();
  const memberId = me?.meProductAccess?.user?.membership?.id;
  const [round, setRound] = useState(0);
  const [index, setIndex] = useState(0);
  const [votes, setVotes] = useState(0);
  const [matches, setMatches] = useState<Pick[]>([]);
  const [matched, setMatched] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [lastAnswer, setLastAnswer] = useState<LastAnswer | null>(null);
  const [entering, setEntering] = useState<{ id: number; from: SwipeDirection } | null>(null);
  const topCard = useRef<TopCardHandle>(null);
  // How far the top card has left (0 to 1); the card under it grows with it.
  const progress = useMotionValue(0);
  const hint = useSwipeHint();
  const setVote = useSetCookSoonVote();
  // One deck per round: it must not change while the member answers it.
  const deck = useQuery({
    queryKey: ["quick-picks", memberId, round],
    queryFn: async () =>
      (
        await graphqlClient.request({
          document: QuickPicksDocument,
          variables: { limit: DECK_SIZE, exclude: notNowStore(memberId).ids() },
        })
      ).quickPicks.map(withListTitle),
    enabled: memberId !== undefined,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const cards = deck.data ?? [];
  const current = cards[index];
  const stack = cards.slice(index, index + 2);
  // The card under the top card renders (and loads) already; warm the one after it.
  const afterNext = cards[index + 2];
  usePreloadImage(afterNext ? cardImageUrl(afterNext) : null);

  useEffect(() => {
    if (!lastAnswer) return;
    const timer = window.setTimeout(() => setLastAnswer(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [lastAnswer]);

  /** One answer at a time: input while one is in flight is ignored. */
  const run = async (work: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const advance = () => {
    setMatched(false);
    setIndex((value) => value + 1);
  };

  const answer = (direction: SwipeDirection) =>
    run(async () => {
      if (!current || matched) return;
      const recipe = current;
      const at = index;
      hint.dismiss();
      setLastAnswer(null);

      if (direction === "left") {
        notNowStore(memberId).add(recipe.id);
        await topCard.current?.flyOut("left");
        setLastAnswer({ kind: "not-now", recipe, index: at });
        advance();
        return;
      }

      const makesMatch = (recipe.cookSoonVoters ?? []).length + 1 >= MATCH_VOTE_COUNT;
      const vote = setVote.mutateAsync({ recipeId: recipe.id, wanted: true });

      if (makesMatch) {
        // The Match shows on this card, so the card comes back to the middle.
        const [, saved] = await Promise.allSettled([topCard.current?.springBack(), vote]);
        if (saved.status === "fulfilled") {
          setVotes((value) => value + 1);
          setMatches((list) => [...list, recipe]);
          setMatched(true);
        }
        return;
      }

      const [, saved] = await Promise.allSettled([topCard.current?.flyOut("right"), vote]);
      if (saved.status === "fulfilled") {
        setVotes((value) => value + 1);
        setLastAnswer({ kind: "cook-soon", recipe, index: at });
        advance();
      } else {
        // The vote failed: the card comes back and the error shows below it.
        await topCard.current?.springBack();
      }
    });

  const undo = () =>
    run(async () => {
      const last = lastAnswer;
      if (!last) return;

      if (last.kind === "cook-soon") {
        try {
          await setVote.mutateAsync({ recipeId: last.recipe.id, wanted: false });
        } catch {
          return;
        }
        setVotes((value) => value - 1);
      } else {
        notNowStore(memberId).remove(last.recipe.id);
      }

      setLastAnswer(null);
      setMatched(false);
      setEntering({ id: last.recipe.id, from: last.kind === "cook-soon" ? "right" : "left" });
      setIndex(last.index);
    });

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable]")) return;

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      if (!current || matched) return;
      event.preventDefault();
      void answer(event.key === "ArrowRight" ? "right" : "left");
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <>
      <PageHeader
        title={t("title")}
        eyebrow={current ? t("progress", { current: index + 1, total: cards.length }) : undefined}
        leading={
          <Link
            href="/"
            aria-label={t("backToHome")}
            className="-ml-2 flex size-11 items-center justify-center rounded-full hover:bg-accent"
          >
            <ArrowLeftIcon aria-hidden="true" className="size-5" />
          </Link>
        }
        actions={
          lastAnswer ? (
            <Button
              variant="ghost"
              size="touch"
              className="-mr-2"
              disabled={busy}
              onClick={() => void undo()}
              aria-label={
                lastAnswer.kind === "not-now"
                  ? t("undoNotNow", { title: lastAnswer.recipe.title })
                  : t("undoCookSoon", { title: lastAnswer.recipe.title })
              }
              data-testid="quick-picks-undo"
            >
              <Undo2Icon data-icon="inline-start" aria-hidden="true" />
              {t("actions.undo", { ns: "common" })}
            </Button>
          ) : undefined
        }
      />
      <main
        className={cn(
          PAGE_X,
          "mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 pt-1 pb-4",
          // Fill the screen between the header and the tab bar on phones.
          current && "h-[calc(100dvh-8.5rem-env(safe-area-inset-bottom))] flex-none lg:h-[calc(100dvh-7rem)]",
        )}
      >
        {deck.error ? (
          <p className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive" role="alert">
            {errorMessage(deck.error)}
          </p>
        ) : deck.isPending ? (
          <div className="flex flex-1 items-center justify-center" aria-busy="true">
            <Spinner className="size-6 text-muted-foreground" />
          </div>
        ) : current ? (
          <>
            <div
              aria-hidden="true"
              className="flex gap-1"
            >
              {cards.map((card, position) => (
                <span
                  key={card.id}
                  className={cn(
                    "h-1 flex-1 rounded-full",
                    position <= index ? "bg-primary" : "bg-border",
                  )}
                />
              ))}
            </div>
            {hint.show && !matched ? (
              <p
                className="-my-1 flex items-center justify-center gap-2 text-sm text-muted-foreground"
                data-testid="swipe-hint"
              >
                <HandIcon aria-hidden="true" className="size-4 shrink-0" />
                {t("swipeHint")}
              </p>
            ) : null}
            <div className="relative -mb-3 min-h-64 flex-1">
              {stack.map((card, position) => (
                <StackCard
                  key={card.id}
                  recipe={card}
                  position={position === 0 ? "top" : "under"}
                  match={position === 0 && matched}
                  locked={busy}
                  progress={progress}
                  handleRef={topCard}
                  enterFrom={entering?.id === card.id ? entering.from : undefined}
                  onRelease={(direction) => void answer(direction)}
                />
              ))}
            </div>
            {setVote.error ? (
              <p className="text-sm text-destructive" role="alert">
                {errorMessage(setVote.error)}
              </p>
            ) : null}
            {matched ? (
              <div className="flex gap-3">
                <PlanRecipeButton recipe={current} />
                <Button
                  size="xl"
                  className="h-14 flex-1 rounded-2xl text-base"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await topCard.current?.flyOut("right");
                      advance();
                    })
                  }
                >
                  {t("next")}
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Button
                  variant="outline"
                  size="xl"
                  className="h-14 rounded-2xl bg-card text-base"
                  disabled={busy}
                  onClick={() => void answer("left")}
                >
                  <XIcon data-icon="inline-start" aria-hidden="true" />
                  {t("notNow")}
                </Button>
                <Button
                  size="xl"
                  className="h-14 rounded-2xl text-base"
                  disabled={busy}
                  onClick={() => void answer("right")}
                >
                  {setVote.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <UtensilsIcon data-icon="inline-start" aria-hidden="true" />
                  )}
                  {t("cookSoon")}
                </Button>
              </div>
            )}
          </>
        ) : (
          <Summary
            votes={votes}
            matches={matches}
            empty={cards.length === 0}
            onAgain={() => {
              setIndex(0);
              setVotes(0);
              setMatches([]);
              setMatched(false);
              setLastAnswer(null);
              setRound((value) => value + 1);
            }}
          />
        )}
      </main>
    </>
  );
}
