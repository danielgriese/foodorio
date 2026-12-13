"use client";

import { LanguagesIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { RecipeTranslationStateFieldsFragment } from "@/graphql/generated/graphql";
import { graphqlErrorMessage } from "@/lib/graphql-client";
import { languageName } from "@/recipes/languages";

type State = RecipeTranslationStateFieldsFragment;
type Translation = NonNullable<State["translation"]>;

type RecipeText = {
  title: string;
  description?: string | null;
  notes?: string | null;
  ingredients?: Array<{
    heading?: string | null;
    original?: string | null;
    name?: string | null;
    qualifiers?: string | null;
  }> | null;
  steps?: Array<{ heading?: string | null; text?: string | null }> | null;
};

/**
 * The Recipe's text in the translation: title, description, notes, and the
 * wording of each ingredient row and step. Amounts, units and the mapped
 * Ingredient stay on the Recipe's own rows. Rows that do not line up keep
 * the original (a stale translation is never applied).
 */
export function translatedText<Recipe extends RecipeText>(recipe: Recipe, translation: Translation): Recipe {
  const ingredients = recipe.ingredients ?? [];
  const steps = recipe.steps ?? [];
  const aligned =
    translation.ingredients.length === ingredients.length && translation.steps.length === steps.length;

  return {
    ...recipe,
    title: translation.title,
    description: recipe.description ? (translation.description ?? recipe.description) : recipe.description,
    notes: recipe.notes ? (translation.notes ?? recipe.notes) : recipe.notes,
    ingredients: aligned
      ? ingredients.map((row, index) => ({
          ...row,
          heading: translation.ingredients[index].heading,
          original: translation.ingredients[index].text,
          name: translation.ingredients[index].name,
          qualifiers: translation.ingredients[index].qualifiers,
        }))
      : ingredients,
    steps: aligned
      ? steps.map((step, index) => ({
          ...step,
          heading: translation.steps[index].heading,
          text: translation.steps[index].text,
        }))
      : steps,
  } as Recipe;
}

const memberLanguageName = (state: State) => languageName(state.memberLanguage.toLowerCase());

/**
 * The translation line under the Recipe title: "Translate to German", or
 * "Translated from English · Show original", or a stale note.
 */
export function TranslationBar({
  state,
  showOriginal,
  onShowOriginal,
  onTranslate,
  pending,
  error,
  sameLanguage,
}: {
  state: State | undefined;
  showOriginal: boolean;
  onShowOriginal: (value: boolean) => void;
  onTranslate: () => void;
  pending: boolean;
  error: unknown;
  /** The last request found the Recipe already in the member's language. */
  sameLanguage: boolean;
}) {
  if (!state) {
    return null;
  }

  const target = memberLanguageName(state);
  const message = graphqlErrorMessage(error);
  const translation = state.translation && !state.stale ? state.translation : null;
  const from = translation?.sourceLanguage ?? state.recipeLanguage;
  const keptLines =
    (translation?.ingredients.filter((row) => row.keptOriginal).length ?? 0) +
    (translation?.steps.filter((step) => step.keptOriginal).length ?? 0);

  if (translation) {
    return (
      <div className="flex flex-col gap-1" data-testid="recipe-translation">
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
          <LanguagesIcon aria-hidden="true" className="size-4 text-primary" />
          <span>
            {showOriginal
              ? `Original${from ? ` in ${languageName(from)}` : ""}`
              : `Translated${from ? ` from ${languageName(from)}` : ""}`}
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            aria-pressed={showOriginal}
            onClick={() => onShowOriginal(!showOriginal)}
            className="flex min-h-8 items-center font-semibold text-primary underline-offset-2 hover:underline"
          >
            {showOriginal ? `Show ${target}` : "Show original"}
          </button>
        </p>
        {!showOriginal && keptLines > 0 ? (
          <p className="text-xs text-muted-foreground">
            {keptLines === 1
              ? "1 line keeps its original wording, so its amounts stay exact."
              : `${keptLines} lines keep their original wording, so their amounts stay exact.`}
          </p>
        ) : null}
      </div>
    );
  }

  if (sameLanguage && !state.canTranslate) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        This Recipe is already in {target}.
      </p>
    );
  }

  if (!state.canTranslate) {
    return null;
  }

  return (
    <div className="flex flex-col items-start gap-1.5" data-testid="recipe-translation">
      {state.stale ? (
        <p className="text-sm text-muted-foreground">
          The Recipe changed after its translation. Translate it again to see it in {target}.
        </p>
      ) : null}
      <Button variant="outline" size="touch" className="bg-card" disabled={pending} onClick={onTranslate}>
        {pending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <LanguagesIcon data-icon="inline-start" aria-hidden="true" />
        )}
        {pending ? "Translating…" : state.stale ? `Translate to ${target} again` : `Translate to ${target}`}
      </Button>
      {message ? (
        <p className="text-sm text-destructive" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
