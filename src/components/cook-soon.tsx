"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { UtensilsIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { SetCookSoonVoteDocument } from "@/graphql/generated/graphql";
import { graphqlClient } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";

import { RECIPE_LIBRARY_QUERY_KEY } from "./app-data";

/** Two or more Cook-soon votes make a Match (see CONTEXT.md). */
export const MATCH_VOTE_COUNT = 2;

type VotedRecipe = {
  id: number;
  title: string;
  cookSoonVoters?: string[] | null;
  cookSoonVotedByMe?: boolean | null;
};

/** Gives or removes the member's own Cook-soon vote. */
export function useSetCookSoonVote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ recipeId, wanted }: { recipeId: number; wanted: boolean }) =>
      graphqlClient.request({
        document: SetCookSoonVoteDocument,
        variables: { recipeId, wanted },
      }),
    onSuccess: async (_data, { recipeId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["recipe", recipeId] }),
        queryClient.invalidateQueries({ queryKey: RECIPE_LIBRARY_QUERY_KEY }),
      ]);
    },
  });
}

/**
 * The vote state to draw: while the member's own change is in flight it
 * already shows the result, so a tap answers at once.
 */
function useVoteState(recipe: VotedRecipe, memberName: string | undefined) {
  const { t } = useTranslation("library");
  const setVote = useSetCookSoonVote();
  const stored = recipe.cookSoonVoters ?? [];
  const storedMine = Boolean(recipe.cookSoonVotedByMe);
  const pending =
    setVote.isPending && setVote.variables.recipeId === recipe.id
      ? setVote.variables.wanted
      : undefined;
  const votedByMe = pending ?? storedMine;
  const me = memberName ?? t("cookSoon.you");
  const voters =
    votedByMe === storedMine
      ? stored
      : votedByMe
        ? [...stored, me]
        : stored.filter((name) => name !== me);

  return {
    voters,
    votedByMe,
    isMatch: voters.length >= MATCH_VOTE_COUNT,
    toggle: () => setVote.mutate({ recipeId: recipe.id, wanted: !votedByMe }),
  };
}

/** Who wants to cook the Recipe soon, as one sentence. `t` is the `library` namespace. */
export function cookSoonSummary(
  voters: string[],
  votedByMe: boolean,
  me: string | undefined,
  t: TFunction<"library">,
): string {
  const others = voters.filter((name) => name !== me || !votedByMe);

  if (voters.length === 0) return t("cookSoon.summary.nobody");
  if (votedByMe && others.length === 0) return t("cookSoon.summary.onlyYou");
  if (votedByMe && others.length === 1) {
    return t("cookSoon.summary.youAndOne", { name: others[0] });
  }
  if (votedByMe) return t("cookSoon.summary.youAndOthers", { count: others.length });
  if (voters.length === 1) return t("cookSoon.summary.one", { name: voters[0] });
  return t("cookSoon.summary.many", {
    names: voters.slice(0, -1).join(", "),
    last: voters.at(-1),
  });
}

function Initials({ names, className }: { names: string[]; className?: string }) {
  return (
    <span className="flex -space-x-1">
      {names.slice(0, 3).map((name, index) => (
        <span
          key={`${name}-${index}`}
          className={cn(
            "flex size-5 items-center justify-center rounded-full text-[11px] leading-none font-bold ring-1",
            className,
          )}
        >
          {name.charAt(0).toUpperCase()}
        </span>
      ))}
    </span>
  );
}

/**
 * The Cook-soon control on a Recipe card: a quiet icon without votes, the
 * voters' initials with votes, and a filled terracotta pill for a Match.
 */
export function CookSoonCardButton({
  recipe,
  memberName,
  className,
}: {
  recipe: VotedRecipe;
  memberName?: string;
  className?: string;
}) {
  const { t } = useTranslation("library");
  const { voters, votedByMe, isMatch, toggle } = useVoteState(recipe, memberName);

  return (
    <button
      type="button"
      aria-pressed={votedByMe}
      aria-label={
        votedByMe
          ? t("cookSoon.removeVote", { title: recipe.title })
          : t("cookSoon.vote", { title: recipe.title })
      }
      title={cookSoonSummary(voters, votedByMe, memberName, t)}
      data-testid="cook-soon-button"
      data-match={isMatch || undefined}
      className={cn(
        "absolute flex h-11 min-w-11 items-center justify-end px-1.5 focus-visible:outline-none",
        className,
      )}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggle();
      }}
    >
      <span
        className={cn(
          "flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-full px-2 shadow-sm backdrop-blur-md transition-colors",
          "ring-ring/60 [button:focus-visible>&]:ring-3",
          isMatch
            ? "bg-primary text-primary-foreground"
            : voters.length > 0
              ? "bg-white text-primary"
              : "bg-black/35 text-white",
        )}
      >
        <UtensilsIcon
          aria-hidden="true"
          className="size-4"
          strokeWidth={votedByMe ? 2.75 : 2}
        />
        {voters.length > 0 ? (
          <Initials
            names={voters}
            className={
              isMatch
                ? "bg-primary-foreground text-primary ring-primary"
                : "bg-primary text-primary-foreground ring-white"
            }
          />
        ) : null}
      </span>
    </button>
  );
}

/** The Cook-soon control on the Recipe screen. */
export function CookSoonPanel({
  recipe,
  memberName,
  children,
}: {
  recipe: VotedRecipe;
  memberName?: string;
  /** Further actions, shown after the vote button. */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation("library");
  const { voters, votedByMe, isMatch, toggle } = useVoteState(recipe, memberName);

  return (
    <section
      aria-label={t("cookSoon.label")}
      className={cn(
        "flex flex-col gap-3 rounded-2xl p-3 sm:flex-row sm:items-center",
        isMatch ? "bg-primary/10" : "bg-secondary",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3 px-1">
        {voters.length > 0 ? (
          <Initials
            names={voters}
            className="size-7 bg-primary text-[13px] text-primary-foreground ring-background"
          />
        ) : (
          <UtensilsIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        )}
        <p
          className={cn("text-[15px] leading-5 font-medium", isMatch && "text-primary")}
          role="status"
        >
          {cookSoonSummary(voters, votedByMe, memberName, t)}
        </p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          aria-pressed={votedByMe}
          onClick={toggle}
          className={cn(
            "flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:flex-none",
            votedByMe
              ? "bg-primary text-primary-foreground hover:bg-primary/90"
              : "border bg-card hover:bg-accent",
          )}
        >
          <UtensilsIcon aria-hidden="true" className="size-4" />
          {votedByMe ? t("cookSoon.youWantThis") : t("cookSoon.label")}
        </button>
        {children}
      </div>
    </section>
  );
}
