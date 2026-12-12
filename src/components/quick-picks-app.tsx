"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  CalendarDaysIcon,
  ClockIcon,
  PartyPopperIcon,
  UtensilsIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  QuickPicksDocument,
  type QuickPicksQuery,
  type RecipeCardFieldsFragment,
} from "@/graphql/generated/graphql";
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";
import { firstInstagramEmbed } from "@/sources/instagram-embed";

import { useMe } from "./app-data";
import { InstagramPlayButton, InstagramPlayer } from "./instagram-player";
import { MATCH_VOTE_COUNT, useSetCookSoonVote } from "./cook-soon";
import { PlanRecipeButton } from "./meal-plan";
import { PAGE_X, PageHeader } from "./page-layout";
import { cardImageUrl, recipeSourceLabel } from "./recipe-card";
import { formatMinutes } from "./recipe-content-model";
import { RecipeImage } from "./recipe-image";

const DECK_SIZE = 10;
const NOT_NOW_DAYS = 7;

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

  return {
    ids: () => Object.keys(read()).map(Number),
    add: (recipeId: number) => {
      try {
        localStorage.setItem(key, JSON.stringify({ ...read(), [recipeId]: Date.now() }));
      } catch {
        // Without storage the card may come back sooner; nothing else breaks.
      }
    },
  };
}

type Pick = RecipeCardFieldsFragment;
type DeckCard = QuickPicksQuery["quickPicks"][number];

function namesText(names: string[]): string {
  return names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * One card of the deck. The parent keys it by Recipe id, so moving to the
 * next card unmounts it and stops an Instagram video that plays on it.
 */
function PickCard({ recipe, match }: { recipe: DeckCard; match: boolean }) {
  const [playing, setPlaying] = useState(false);
  const voters = recipe.cookSoonVoters ?? [];
  const meta = [recipe.course, recipeSourceLabel(recipe)].filter(Boolean).join(" · ");
  const time = formatMinutes(recipe.totalTimeMinutes);
  const embed = firstInstagramEmbed([recipe.source, ...(recipe.alsoSeenOn ?? [])]);

  return (
    <article
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl bg-card shadow-raised ring-1 ring-black/5"
      data-testid="quick-pick-card"
    >
      <div className="relative min-h-40 flex-1">
        <RecipeImage
          src={cardImageUrl(recipe)}
          alt=""
          seed={recipe.id}
          title={recipe.title}
          hint={recipe.course}
          priority
          sizes="(min-width: 640px) 480px, 100vw"
          className="absolute inset-0 size-full"
        />
        {time ? (
          <span className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-sm font-medium text-white backdrop-blur-md">
            <ClockIcon aria-hidden="true" className="size-4" />
            {time}
          </span>
        ) : null}
        {voters.length > 0 && !match ? (
          <span className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-sm font-semibold text-primary shadow-sm">
            <UtensilsIcon aria-hidden="true" className="size-4" />
            {namesText(voters)} {voters.length === 1 ? "wants" : "want"} this
          </span>
        ) : null}
        {embed && !match ? (
          <InstagramPlayButton
            embed={embed}
            size="icon"
            onPlay={() => setPlaying(true)}
            className="absolute right-3 bottom-3"
          />
        ) : null}
        {embed && playing && !match ? (
          // Plays over the photo, inside the card; "Cook soon" and "Not now"
          // stay below and untouched.
          <InstagramPlayer
            embed={embed}
            title={recipe.title}
            fill
            onClose={() => setPlaying(false)}
            className="absolute inset-0 bg-card p-2 pb-0"
          />
        ) : null}
        {match ? (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-primary/90 p-6 text-center text-primary-foreground"
          >
            <PartyPopperIcon aria-hidden="true" className="size-12" />
            <p className="font-heading text-4xl font-semibold">Match!</p>
            <p className="text-lg">
              You and {namesText(voters)}{" "}
              {voters.length === 1 ? "both want" : "all want"} this.
            </p>
          </div>
        ) : null}
      </div>
      <div className="flex flex-col gap-1 p-4">
        <h2 className="line-clamp-2 font-heading text-2xl leading-7 font-semibold tracking-tight">
          <Link href={`/recipes/${recipe.id}`} className="hover:underline">
            {recipe.title}
          </Link>
        </h2>
        <p className="truncate text-sm text-muted-foreground">{meta}</p>
      </div>
    </article>
  );
}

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
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-8 text-center">
      <span className="flex size-16 items-center justify-center rounded-3xl bg-accent text-accent-foreground">
        <PartyPopperIcon aria-hidden="true" className="size-8" />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <h2 className="font-heading text-3xl font-semibold tracking-tight">
          {empty
            ? "Nothing left to pick"
            : matches.length === 0
              ? "Round done"
              : matches.length === 1
                ? "1 Match this round"
                : `${matches.length} Matches this round`}
        </h2>
        <p className="text-muted-foreground">
          {empty
            ? "You answered every Recipe. New Recipes and new votes bring new cards."
            : votes === 0
              ? "You voted for no Recipe this time."
              : `You voted for ${votes} ${votes === 1 ? "Recipe" : "Recipes"}. They are on the Cook-soon list now.`}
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
            Another round
          </Button>
        )}
        <Link href="/plan" className={buttonVariants({ size: "touch" })}>
          <CalendarDaysIcon data-icon="inline-start" aria-hidden="true" />
          Open the Meal plan
        </Link>
      </div>
    </div>
  );
}

/**
 * Quick picks: one member answers a short deck, one card at a time, with
 * "Cook soon" or "Not now". The other members' votes come first, so one
 * answer can make a Match.
 */
export function QuickPicksApp() {
  const { data: me } = useMe();
  const memberId = me?.meProductAccess?.user?.membership?.id;
  const [round, setRound] = useState(0);
  const [index, setIndex] = useState(0);
  const [votes, setVotes] = useState(0);
  const [matches, setMatches] = useState<Pick[]>([]);
  const [matched, setMatched] = useState(false);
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
      ).quickPicks,
    enabled: memberId !== undefined,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const cards = deck.data ?? [];
  const current = cards[index];
  const next = () => {
    setMatched(false);
    setIndex((value) => value + 1);
  };

  return (
    <>
      <PageHeader
        title="Quick picks"
        eyebrow={current ? `${index + 1} of ${cards.length}` : undefined}
        leading={
          <Link
            href="/"
            aria-label="Back to Home"
            className="-ml-2 flex size-11 items-center justify-center rounded-full hover:bg-accent"
          >
            <ArrowLeftIcon aria-hidden="true" className="size-5" />
          </Link>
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
            {graphqlErrorMessage(deck.error)}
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
            <PickCard key={current.id} recipe={current} match={matched} />
            {setVote.error ? (
              <p className="text-sm text-destructive" role="alert">
                {graphqlErrorMessage(setVote.error)}
              </p>
            ) : null}
            {matched ? (
              <div className="flex gap-3">
                <PlanRecipeButton recipe={current} />
                <Button size="xl" className="h-14 flex-1 rounded-2xl text-base" onClick={next}>
                  Next
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Button
                  variant="outline"
                  size="xl"
                  className="h-14 rounded-2xl bg-card text-base"
                  disabled={setVote.isPending}
                  onClick={() => {
                    notNowStore(memberId).add(current.id);
                    next();
                  }}
                >
                  <XIcon data-icon="inline-start" aria-hidden="true" />
                  Not now
                </Button>
                <Button
                  size="xl"
                  className="h-14 rounded-2xl text-base"
                  disabled={setVote.isPending}
                  onClick={() =>
                    setVote.mutate(
                      { recipeId: current.id, wanted: true },
                      {
                        onSuccess: () => {
                          setVotes((value) => value + 1);

                          if ((current.cookSoonVoters ?? []).length + 1 >= MATCH_VOTE_COUNT) {
                            setMatches((list) => [...list, current]);
                            setMatched(true);
                          } else {
                            next();
                          }
                        },
                      },
                    )
                  }
                >
                  {setVote.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <UtensilsIcon data-icon="inline-start" aria-hidden="true" />
                  )}
                  Cook soon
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
              setRound((value) => value + 1);
            }}
          />
        )}
      </main>
    </>
  );
}
