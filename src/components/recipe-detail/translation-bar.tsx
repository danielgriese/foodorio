"use client";

import { LanguagesIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { RecipeTranslationStateFieldsFragment } from "@/graphql/generated/graphql";
import { useUiLanguage } from "@/i18n/format";
import type { UiLanguage } from "@/i18n/settings";
import { useServerMessage } from "@/i18n/use-server-message";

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

/** The name of a language in the interface language ("Italian", „Italienisch“); the code when unknown. */
function languageName(code: string, language: UiLanguage): string {
  try {
    return new Intl.DisplayNames([language], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * The translation line under the Recipe title: "Translated from English ·
 * Show original", or "Translating…" while the automatic translation runs.
 * When that run failed: "Translate to German", with a stale note after an
 * edit.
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
  const { t } = useTranslation("recipe");
  const language = useUiLanguage();
  const { errorMessage } = useServerMessage();

  if (!state) {
    return null;
  }

  const target = languageName(state.memberLanguage.toLowerCase(), language);
  const message = errorMessage(error);
  const translation = state.translation && !state.stale ? state.translation : null;
  const fromCode = translation?.sourceLanguage ?? state.recipeLanguage;
  const from = fromCode ? languageName(fromCode, language) : null;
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
              ? from
                ? t("translation.originalIn", { language: from })
                : t("translation.original")
              : from
                ? t("translation.translatedFrom", { language: from })
                : t("translation.translated")}
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            aria-pressed={showOriginal}
            onClick={() => onShowOriginal(!showOriginal)}
            className="flex min-h-8 items-center font-semibold text-primary underline-offset-2 hover:underline"
          >
            {showOriginal
              ? t("translation.showLanguage", { language: target })
              : t("translation.showOriginal")}
          </button>
        </p>
        {!showOriginal && keptLines > 0 ? (
          <p className="text-xs text-muted-foreground">
            {t("translation.keptLines", { count: keptLines })}
          </p>
        ) : null}
      </div>
    );
  }

  if (sameLanguage && !state.canTranslate) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        {t("translation.alreadyIn", { language: target })}
      </p>
    );
  }

  if (!state.canTranslate) {
    return null;
  }

  if (state.translating) {
    return (
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground" role="status">
        <Spinner className="text-primary" />
        {t("translation.translating")}
      </p>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5" data-testid="recipe-translation">
      {state.stale ? (
        <p className="text-sm text-muted-foreground">
          {t("translation.stale", { language: target })}
        </p>
      ) : null}
      <Button variant="outline" size="touch" className="bg-card" disabled={pending} onClick={onTranslate}>
        {pending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <LanguagesIcon data-icon="inline-start" aria-hidden="true" />
        )}
        {pending
          ? t("translation.translating")
          : state.stale
            ? t("translation.translateAgain", { language: target })
            : t("translation.translateTo", { language: target })}
      </Button>
      {message ? (
        <p className="text-sm text-destructive" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
