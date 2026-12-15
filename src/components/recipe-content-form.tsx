"use client";

import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { RecipeContentInput } from "@/graphql/generated/graphql";
import { useEnumLabel } from "@/i18n/enum-labels";
import {
  RECIPE_COURSES,
  RECIPE_CUISINES,
  RECIPE_OCCASIONS,
  type RecipeCourse,
  type RecipeCuisine,
  type RecipeOccasion,
} from "@/recipes/recipe-classification";
import type { EstimableField } from "@/recipes/recipe-estimates";
import { RECIPE_DIETS, RECIPE_DIFFICULTIES, type RecipeDifficulty } from "@/recipes/recipe-content";

import {
  type ContentSource,
  ingredientLines,
  type RecipeFormState,
  showsEstimate,
  toContentInput,
  toFormState,
} from "./recipe-content-model";
import {
  IngredientMappingPanel,
  type IngredientSuggestionsResult,
} from "./ingredient-mapping-panel";
import { RecipeRowEditor } from "./recipe-row-editor";
import { RecipeImage } from "./recipe-image";
import { RecipePhotoActions } from "./recipe-photo-actions";

/** Quiet marker on a label whose value the model estimated. */
function EstimateMark() {
  const { t } = useTranslation("recipeForm");

  return (
    <span
      data-testid="estimate-mark"
      className="ml-1 rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground"
    >
      {t("fields.estimated")}
    </span>
  );
}

function EditorSection({
  enabled,
  title,
  collapsed,
  children,
}: {
  enabled: boolean;
  title?: string;
  collapsed?: boolean;
  children: React.ReactNode;
}) {
  if (!enabled) return children;
  const panel = "rounded-2xl bg-card px-4 py-4 shadow-card sm:p-5";
  if (collapsed) {
    return (
      <details className="group rounded-2xl bg-card px-4 shadow-card sm:px-5">
        <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 font-heading text-xl font-semibold tracking-tight [&::-webkit-details-marker]:hidden">
          {title}
          <ChevronDownIcon className="size-5 shrink-0 text-muted-foreground group-open:rotate-180" />
        </summary>
        <FieldGroup className="pb-5">{children}</FieldGroup>
      </details>
    );
  }
  return (
    <FieldGroup className={panel}>
      {title ? (
        <h2 className="font-heading text-xl font-semibold tracking-tight">{title}</h2>
      ) : null}
      {children}
    </FieldGroup>
  );
}

/**
 * Editable Recipe content, shared by Capture review and Recipe editing.
 * `actions` renders the submit buttons; they read the current input via `getInput()`.
 */
export function RecipeContentForm({
  source,
  actions,
  showIngredientMapping = false,
  suggestIngredients,
  recipePhoto,
  afterClassification,
}: {
  source: ContentSource;
  /** Show the per-line Ingredient mapping (Recipe editing). */
  showIngredientMapping?: boolean;
  /** "Suggest Ingredients" in the mapping panel; absent when the model is off. */
  suggestIngredients?: () => Promise<IngredientSuggestionsResult>;
  /**
   * Recipe editing: "Take or choose a photo" and "Remove image" change the
   * Recipe image at once; `onChanged` reloads the Recipe.
   */
  recipePhoto?: { recipeId: number; onChanged: () => Promise<void> };
  /** Shown after the classification fields (the Capture review's Folders line). */
  afterClassification?: React.ReactNode;
  actions: (getInput: () => RecipeContentInput, dirty: boolean) => React.ReactNode;
}) {
  const { t } = useTranslation("recipeForm");
  const label = useEnumLabel();
  const editing = Boolean(recipePhoto);
  const [initial] = useState(() => toFormState(source, editing));
  const [form, setForm] = useState<RecipeFormState>(initial);
  const [savedImageUrl, setSavedImageUrl] = useState(initial.imageUrl);
  const dirty =
    editing && JSON.stringify(form) !== JSON.stringify({ ...initial, imageUrl: savedImageUrl });
  const controls = actions(() => toContentInput(form, source), dirty);
  // The marker goes away as soon as the member changes the value.
  const mark = (field: EstimableField) =>
    showsEstimate(form, source, field) ? <EstimateMark /> : null;
  const set = <Key extends keyof RecipeFormState>(key: Key, value: RecipeFormState[Key]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const text = (key: keyof RecipeFormState) => ({
    value: form[key] as string,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      set(key, event.target.value as never),
  });
  const imagePreview =
    form.imageUrl === (source.imageUrl ?? "")
      ? (source.image?.sizes?.hero?.url ?? source.image?.url ?? form.imageUrl)
      : form.imageUrl;

  return (
    <form
      className={
        editing
          ? "flex min-w-0 flex-col gap-4 [&_input]:scroll-mt-24 [&_textarea]:scroll-mt-24"
          : "flex flex-col gap-8"
      }
      onSubmit={(event) => event.preventDefault()}
    >
      {editing ? controls : null}
      <FieldGroup className={editing ? "gap-4" : undefined}>
        <EditorSection enabled={editing}>
          <Field>
            <FieldLabel htmlFor="recipe-title">{t("fields.title")}</FieldLabel>
            {editing ? (
              <Textarea
                className="min-h-11 resize-none font-medium"
                rows={1}
                id="recipe-title"
                required
                {...text("title")}
              />
            ) : (
              <Input id="recipe-title" required {...text("title")} />
            )}
          </Field>

          {recipePhoto ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <RecipeImage
                  src={imagePreview}
                  alt={form.title}
                  className="size-20 shrink-0 rounded-xl sm:size-24"
                />
                <RecipePhotoActions
                  {...recipePhoto}
                  hasImage={Boolean(imagePreview)}
                  onChanged={async () => {
                    set("imageUrl", "");
                    setSavedImageUrl("");
                    await recipePhoto.onChanged();
                  }}
                />
              </div>
              <details>
                <summary className="min-h-11 cursor-pointer content-center text-sm font-medium text-primary">
                  {t("fields.imageUrl")}
                </summary>
                <Input
                  aria-label={t("fields.imageUrl")}
                  id="recipe-image-url"
                  type="url"
                  onInvalid={(event) => {
                    const details = event.currentTarget.closest("details");
                    if (details) details.open = true;
                  }}
                  placeholder={t("fields.imageUrlPlaceholder")}
                  {...text("imageUrl")}
                />
                <FieldDescription className="mt-2">{t("fields.imageHintUrl")}</FieldDescription>
              </details>
            </div>
          ) : (
            <Field>
              <FieldLabel htmlFor="recipe-image-url">{t("fields.imageUrl")}</FieldLabel>
              {imagePreview ? (
                <RecipeImage
                  src={imagePreview}
                  alt={form.title}
                  className="aspect-video w-full max-w-md rounded-lg"
                />
              ) : null}
              <Input id="recipe-image-url" type="url" {...text("imageUrl")} />
              <FieldDescription>{t("fields.imageHintUrl")}</FieldDescription>
            </Field>
          )}

          <Field>
            <FieldLabel htmlFor="recipe-description">{t("fields.description")}</FieldLabel>
            <Textarea id="recipe-description" rows={3} {...text("description")} />
          </Field>
        </EditorSection>
        <EditorSection enabled={editing} title={t("edit.timing")}>
          <div className="grid grid-cols-2 items-end gap-4 sm:grid-cols-4 [&_label]:flex-wrap [&_label]:gap-1">
            <Field>
              <FieldLabel htmlFor="recipe-servings">
                {label("estimableField", "servings")}
                {mark("servings")}
              </FieldLabel>
              <Input id="recipe-servings" inputMode="numeric" {...text("servings")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="recipe-prep">
                {t("fields.prep")}
                {mark("prepTimeMinutes")}
              </FieldLabel>
              <Input id="recipe-prep" inputMode="numeric" {...text("prepTimeMinutes")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="recipe-cook">
                {t("fields.cook")}
                {mark("cookTimeMinutes")}
              </FieldLabel>
              <Input id="recipe-cook" inputMode="numeric" {...text("cookTimeMinutes")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="recipe-total">
                {t("fields.total")}
                {mark("totalTimeMinutes")}
              </FieldLabel>
              <Input id="recipe-total" inputMode="numeric" {...text("totalTimeMinutes")} />
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="recipe-yield">{t("fields.yieldNote")}</FieldLabel>
            <Input
              id="recipe-yield"
              placeholder={t("fields.yieldPlaceholder")}
              {...text("yieldText")}
            />
          </Field>
        </EditorSection>
        <EditorSection enabled={editing}>
          {Array.isArray(form.ingredientsText) ? (
            <RecipeRowEditor
              kind="ingredients"
              rows={form.ingredientsText}
              onChange={(rows) => set("ingredientsText", rows)}
            />
          ) : (
            <Field>
              <FieldLabel htmlFor="recipe-ingredients">{t("fields.ingredients")}</FieldLabel>
              <Textarea
                id="recipe-ingredients"
                rows={10}
                className="font-mono text-sm"
                {...text("ingredientsText")}
              />
              <FieldDescription>{t("fields.ingredientsHint")}</FieldDescription>
            </Field>
          )}
          {showIngredientMapping ? (
            <IngredientMappingPanel
              lines={ingredientLines(form)}
              stored={
                new Map(
                  (source.ingredients ?? []).map((ingredient) => [
                    ingredient.original ?? "",
                    ingredient.ingredient
                      ? {
                          id: ingredient.ingredient.id,
                          label: ingredient.ingredient.label ?? "",
                        }
                      : null,
                  ]),
                )
              }
              choices={form.ingredientChoices}
              suggest={suggestIngredients}
              onChoose={(line, choice) =>
                setForm((current) => {
                  const { [line]: _removed, ...rest } = current.ingredientChoices;
                  void _removed;
                  return {
                    ...current,
                    ingredientChoices: choice ? { ...rest, [line]: choice } : rest,
                  };
                })
              }
            />
          ) : null}
        </EditorSection>

        <EditorSection enabled={editing}>
          {Array.isArray(form.stepsText) ? (
            <RecipeRowEditor
              kind="steps"
              rows={form.stepsText}
              onChange={(rows) => set("stepsText", rows)}
            />
          ) : (
            <Field>
              <FieldLabel htmlFor="recipe-steps">{t("fields.steps")}</FieldLabel>
              <Textarea id="recipe-steps" rows={10} {...text("stepsText")} />
              <FieldDescription>{t("fields.stepsHint")}</FieldDescription>
            </Field>
          )}
          <Field orientation="horizontal">
            <Checkbox
              id="recipe-handoff"
              checked={form.instructionsHandoff}
              onCheckedChange={(checked) => set("instructionsHandoff", checked === true)}
            />
            <FieldLabel htmlFor="recipe-handoff">{t("fields.handoff")}</FieldLabel>
          </Field>
        </EditorSection>
        <EditorSection enabled={editing} title={t("edit.classification")} collapsed>
          <Field>
            <FieldLabel htmlFor="recipe-tags">{t("fields.tags")}</FieldLabel>
            <Input id="recipe-tags" placeholder={t("fields.tagsPlaceholder")} {...text("tags")} />
            <FieldDescription>{t("fields.tagsHint")}</FieldDescription>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="recipe-course">
                {label("estimableField", "course")}
                {mark("course")}
              </FieldLabel>
              <NativeSelect
                id="recipe-course"
                value={form.course}
                onChange={(event) => set("course", event.target.value as RecipeCourse | "")}
              >
                <NativeSelectOption value="">{t("fields.notSet")}</NativeSelectOption>
                {RECIPE_COURSES.map((course) => (
                  <NativeSelectOption key={course} value={course}>
                    {label("course", course)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="recipe-cuisine">
                {label("estimableField", "cuisine")}
                {mark("cuisine")}
              </FieldLabel>
              <NativeSelect
                id="recipe-cuisine"
                value={form.cuisine}
                onChange={(event) => set("cuisine", event.target.value as RecipeCuisine | "")}
              >
                <NativeSelectOption value="">{t("fields.notSet")}</NativeSelectOption>
                {RECIPE_CUISINES.map((cuisine) => (
                  <NativeSelectOption key={cuisine} value={cuisine}>
                    {label("cuisine", cuisine)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="recipe-difficulty">
                {label("estimableField", "difficulty")}
                {mark("difficulty")}
              </FieldLabel>
              <NativeSelect
                id="recipe-difficulty"
                value={form.difficulty}
                onChange={(event) => set("difficulty", event.target.value as RecipeDifficulty | "")}
              >
                <NativeSelectOption value="">{t("fields.notSet")}</NativeSelectOption>
                {RECIPE_DIFFICULTIES.map((difficulty) => (
                  <NativeSelectOption key={difficulty} value={difficulty}>
                    {label("difficulty", difficulty)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="recipe-occasion">
                {label("estimableField", "occasion")}
                {mark("occasion")}
              </FieldLabel>
              <NativeSelect
                id="recipe-occasion"
                value={form.occasion}
                onChange={(event) => set("occasion", event.target.value as RecipeOccasion | "")}
              >
                <NativeSelectOption value="">{t("fields.notSet")}</NativeSelectOption>
                {RECIPE_OCCASIONS.map((occasion) => (
                  <NativeSelectOption key={occasion} value={occasion}>
                    {editing
                      ? label("occasion", occasion)
                      : t("fields.occasionOption", {
                          label: label("occasion", occasion),
                          description: label("occasionDescription", occasion),
                        })}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {editing && form.occasion ? (
                <FieldDescription>{label("occasionDescription", form.occasion)}</FieldDescription>
              ) : null}
            </Field>
          </div>

          <FieldSet>
            <FieldLegend variant="label">
              {t("fields.diet")}
              {mark("diets")}
            </FieldLegend>
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              {RECIPE_DIETS.map((diet) => (
                <Field key={diet} orientation="horizontal" className="w-auto">
                  <Checkbox
                    id={`recipe-diet-${diet}`}
                    checked={form.diets.includes(diet)}
                    onCheckedChange={(checked) =>
                      set(
                        "diets",
                        checked === true
                          ? [...form.diets, diet]
                          : form.diets.filter((value) => value !== diet),
                      )
                    }
                  />
                  <FieldLabel htmlFor={`recipe-diet-${diet}`}>{label("diet", diet)}</FieldLabel>
                </Field>
              ))}
            </div>
          </FieldSet>
        </EditorSection>
        {afterClassification}
        <EditorSection enabled={editing} title={t("edit.source")} collapsed>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="recipe-publisher">{t("fields.publisher")}</FieldLabel>
              <Input id="recipe-publisher" {...text("publisher")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="recipe-creator">{t("fields.creator")}</FieldLabel>
              <Input id="recipe-creator" {...text("creatorName")} />
            </Field>
          </div>
        </EditorSection>
        <EditorSection enabled={editing}>
          <Field>
            <FieldLabel htmlFor="recipe-notes">{t("fields.notes")}</FieldLabel>
            <Textarea id="recipe-notes" rows={3} {...text("notes")} />
          </Field>
        </EditorSection>
      </FieldGroup>

      {!editing ? controls : null}
    </form>
  );
}
