"use client";

import { useState } from "react";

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
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { RecipeContentInput } from "@/graphql/generated/graphql";
import {
  COURSE_LABELS,
  CUISINE_LABELS,
  OCCASION_DESCRIPTIONS,
  OCCASION_LABELS,
  RECIPE_COURSES,
  RECIPE_CUISINES,
  RECIPE_OCCASIONS,
  type RecipeCourse,
  type RecipeCuisine,
  type RecipeOccasion,
} from "@/recipes/recipe-classification";
import type { EstimableField } from "@/recipes/recipe-estimates";
import {
  RECIPE_DIETS,
  RECIPE_DIFFICULTIES,
  type RecipeDifficulty,
} from "@/recipes/recipe-content";

import {
  type ContentSource,
  DIET_LABELS,
  DIFFICULTY_LABELS,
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
import { RecipeImage } from "./recipe-image";
import { RecipePhotoActions } from "./recipe-photo-actions";

/** Quiet marker on a label whose value the model estimated. */
function EstimateMark() {
  return (
    <span
      data-testid="estimate-mark"
      className="ml-1 rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground"
    >
      estimated
    </span>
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
  actions: (getInput: () => RecipeContentInput) => React.ReactNode;
}) {
  const [form, setForm] = useState<RecipeFormState>(() => toFormState(source));
  // The marker goes away as soon as the member changes the value.
  const mark = (field: EstimableField) =>
    showsEstimate(form, source, field) ? <EstimateMark /> : null;
  const set = <Key extends keyof RecipeFormState>(
    key: Key,
    value: RecipeFormState[Key],
  ) => setForm((current) => ({ ...current, [key]: value }));
  const text = (key: keyof RecipeFormState) => ({
    value: form[key] as string,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => set(key, event.target.value as never),
  });
  const imagePreview =
    form.imageUrl === (source.imageUrl ?? "")
      ? (source.image?.sizes?.hero?.url ?? source.image?.url ?? form.imageUrl)
      : form.imageUrl;

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(event) => event.preventDefault()}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="recipe-title">Title</FieldLabel>
          <Input id="recipe-title" required {...text("title")} />
        </Field>

        <Field>
          <FieldLabel htmlFor="recipe-image-url">
            {recipePhoto ? "Recipe image or image URL" : "Image URL"}
          </FieldLabel>
          {imagePreview ? (
            <RecipeImage
              src={imagePreview}
              alt={form.title}
              className="aspect-video w-full max-w-md rounded-lg"
            />
          ) : null}
          {recipePhoto ? (
            <RecipePhotoActions
              {...recipePhoto}
              hasImage={Boolean(imagePreview)}
              onChanged={async () => {
                // The member photo replaces the URL image.
                set("imageUrl", "");
                await recipePhoto.onChanged();
              }}
            />
          ) : null}
          <Input
            id="recipe-image-url"
            type="url"
            placeholder={recipePhoto ? "Or paste an image URL" : undefined}
            {...text("imageUrl")}
          />
          <FieldDescription>
            {recipePhoto
              ? "A photo is saved to the Recipe at once. Or paste an image URL: it is downloaded on save."
              : "Clear it to remove the image. A new URL is downloaded on save."}
          </FieldDescription>
        </Field>

        <Field>
          <FieldLabel htmlFor="recipe-description">Description</FieldLabel>
          <Textarea id="recipe-description" rows={3} {...text("description")} />
        </Field>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field>
            <FieldLabel htmlFor="recipe-servings">
              Servings
              {mark("servings")}
            </FieldLabel>
            <Input
              id="recipe-servings"
              inputMode="numeric"
              {...text("servings")}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="recipe-prep">
              Prep (min)
              {mark("prepTimeMinutes")}
            </FieldLabel>
            <Input
              id="recipe-prep"
              inputMode="numeric"
              {...text("prepTimeMinutes")}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="recipe-cook">
              Cook (min)
              {mark("cookTimeMinutes")}
            </FieldLabel>
            <Input
              id="recipe-cook"
              inputMode="numeric"
              {...text("cookTimeMinutes")}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="recipe-total">
              Total (min)
              {mark("totalTimeMinutes")}
            </FieldLabel>
            <Input
              id="recipe-total"
              inputMode="numeric"
              {...text("totalTimeMinutes")}
            />
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="recipe-yield">Yield note</FieldLabel>
          <Input id="recipe-yield" placeholder="e.g. 1 loaf" {...text("yieldText")} />
        </Field>

        <Field>
          <FieldLabel htmlFor="recipe-ingredients">Ingredients</FieldLabel>
          <Textarea
            id="recipe-ingredients"
            rows={10}
            className="font-mono text-sm"
            {...text("ingredientsText")}
          />
          <FieldDescription>
            One ingredient per line, as written. Start a line with # for a
            group heading, e.g. &quot;# For the sauce&quot;.
          </FieldDescription>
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
        </Field>

        <Field>
          <FieldLabel htmlFor="recipe-steps">Preparation steps</FieldLabel>
          <Textarea
            id="recipe-steps"
            rows={10}
            {...text("stepsText")}
          />
          <FieldDescription>
            One step per line. Start a line with # for a section heading.
          </FieldDescription>
        </Field>

        <Field orientation="horizontal">
          <Checkbox
            id="recipe-handoff"
            checked={form.instructionsHandoff}
            onCheckedChange={(checked) => set("instructionsHandoff", checked === true)}
          />
          <FieldLabel htmlFor="recipe-handoff">
            Instructions stay at the Source (Open original to cook)
          </FieldLabel>
        </Field>

        <Field>
          <FieldLabel htmlFor="recipe-tags">Tags</FieldLabel>
          <Input id="recipe-tags" placeholder="pasta, quick" {...text("tags")} />
          <FieldDescription>Separate tags with commas.</FieldDescription>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="recipe-course">
              Course
              {mark("course")}
            </FieldLabel>
            <NativeSelect
              id="recipe-course"
              value={form.course}
              onChange={(event) => set("course", event.target.value as RecipeCourse | "")}
            >
              <NativeSelectOption value="">Not set</NativeSelectOption>
              {RECIPE_COURSES.map((course) => (
                <NativeSelectOption key={course} value={course}>
                  {COURSE_LABELS[course]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="recipe-cuisine">
              Cuisine
              {mark("cuisine")}
            </FieldLabel>
            <NativeSelect
              id="recipe-cuisine"
              value={form.cuisine}
              onChange={(event) => set("cuisine", event.target.value as RecipeCuisine | "")}
            >
              <NativeSelectOption value="">Not set</NativeSelectOption>
              {RECIPE_CUISINES.map((cuisine) => (
                <NativeSelectOption key={cuisine} value={cuisine}>
                  {CUISINE_LABELS[cuisine]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="recipe-difficulty">
              Difficulty
              {mark("difficulty")}
            </FieldLabel>
            <NativeSelect
              id="recipe-difficulty"
              value={form.difficulty}
              onChange={(event) =>
                set("difficulty", event.target.value as RecipeDifficulty | "")
              }
            >
              <NativeSelectOption value="">Not set</NativeSelectOption>
              {RECIPE_DIFFICULTIES.map((difficulty) => (
                <NativeSelectOption key={difficulty} value={difficulty}>
                  {DIFFICULTY_LABELS[difficulty]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="recipe-occasion">
              Occasion
              {mark("occasion")}
            </FieldLabel>
            <NativeSelect
              id="recipe-occasion"
              value={form.occasion}
              onChange={(event) => set("occasion", event.target.value as RecipeOccasion | "")}
            >
              <NativeSelectOption value="">Not set</NativeSelectOption>
              {RECIPE_OCCASIONS.map((occasion) => (
                <NativeSelectOption key={occasion} value={occasion}>
                  {OCCASION_LABELS[occasion]}: {OCCASION_DESCRIPTIONS[occasion]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        </div>

        <FieldSet>
          <FieldLegend variant="label">
            Diet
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
                <FieldLabel htmlFor={`recipe-diet-${diet}`}>
                  {DIET_LABELS[diet]}
                </FieldLabel>
              </Field>
            ))}
          </div>
        </FieldSet>

        {afterClassification}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="recipe-publisher">Publisher / platform</FieldLabel>
            <Input id="recipe-publisher" {...text("publisher")} />
          </Field>
          <Field>
            <FieldLabel htmlFor="recipe-creator">Creator</FieldLabel>
            <Input id="recipe-creator" {...text("creatorName")} />
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="recipe-notes">Notes</FieldLabel>
          <Textarea id="recipe-notes" rows={3} {...text("notes")} />
        </Field>
      </FieldGroup>

      {actions(() => toContentInput(form, source))}
    </form>
  );
}
