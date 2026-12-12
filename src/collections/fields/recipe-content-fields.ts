import type { Field } from "payload";

import { relationshipId } from "../../access/household-access";
import {
  EMPTY_RECIPE_CONTENT,
  normalizeRecipeContent,
  RECIPE_DIETS,
  RECIPE_DIFFICULTIES,
  type RecipeContent,
} from "../../recipes/recipe-content";
import {
  COURSE_LABELS,
  CUISINE_LABELS,
  OCCASION_LABELS,
  RECIPE_COURSES,
  RECIPE_CUISINES,
  RECIPE_OCCASIONS,
} from "../../recipes/recipe-classification";
import {
  ESTIMABLE_FIELD_LABELS,
  ESTIMABLE_FIELDS,
} from "../../recipes/recipe-estimates";

/**
 * Recipe content fields shared by Recipes and Capture drafts so both have the
 * same GraphQL shape. `title` is defined per collection because only a Recipe
 * requires it.
 */
export const recipeContentFields: Field[] = [
  { name: "description", type: "textarea" },
  {
    name: "image",
    type: "upload",
    relationTo: "media",
    admin: { description: "Cached copy of the Source image." },
  },
  {
    name: "imageUrl",
    type: "text",
    admin: { description: "Original remote image URL." },
  },
  { name: "servings", type: "number", min: 1 },
  { name: "yieldText", type: "text" },
  { name: "prepTimeMinutes", type: "number", min: 0, index: true },
  { name: "cookTimeMinutes", type: "number", min: 0 },
  { name: "totalTimeMinutes", type: "number", min: 0, index: true },
  {
    name: "ingredients",
    type: "array",
    fields: [
      { name: "heading", type: "text" },
      { name: "original", type: "text", required: true },
      { name: "quantity", type: "number" },
      { name: "quantityMax", type: "number" },
      { name: "unit", type: "text" },
      { name: "name", type: "text" },
      { name: "qualifiers", type: "text" },
      {
        name: "ingredient",
        type: "relationship",
        relationTo: "ingredients",
        admin: { description: "The mapped Ingredient, if any." },
      },
      {
        name: "ingredientSource",
        type: "select",
        options: ["auto", "member"],
        admin: {
          description:
            "auto: mapped from approved aliases. member: confirmed or cleared by a Household member.",
        },
      },
    ],
  },
  {
    name: "steps",
    type: "array",
    fields: [
      { name: "heading", type: "text" },
      { name: "text", type: "textarea", required: true },
    ],
  },
  { name: "tags", type: "text", hasMany: true },
  {
    name: "course",
    type: "select",
    index: true,
    options: RECIPE_COURSES.map((value) => ({ value, label: COURSE_LABELS[value] })),
  },
  {
    name: "cuisine",
    type: "select",
    index: true,
    options: RECIPE_CUISINES.map((value) => ({ value, label: CUISINE_LABELS[value] })),
  },
  {
    name: "occasion",
    type: "select",
    index: true,
    options: RECIPE_OCCASIONS.map((value) => ({ value, label: OCCASION_LABELS[value] })),
  },
  {
    name: "diets",
    type: "select",
    hasMany: true,
    options: [...RECIPE_DIETS],
  },
  {
    name: "difficulty",
    type: "select",
    options: [...RECIPE_DIFFICULTIES],
  },
  {
    name: "estimatedFields",
    type: "select",
    hasMany: true,
    options: ESTIMABLE_FIELDS.map((value) => ({ value, label: ESTIMABLE_FIELD_LABELS[value] })),
    admin: {
      description:
        "Fields whose value the model estimated because the Source did not state it. A member's edit removes the field.",
    },
  },
  { name: "notes", type: "textarea" },
  { name: "publisher", type: "text" },
  { name: "creatorName", type: "text" },
  {
    name: "instructionsHandoff",
    type: "checkbox",
    defaultValue: false,
    admin: {
      description:
        "The cooking instructions stay at the Source (e.g. Cookidoo).",
    },
  },
];

type StoredRecipeContent = {
  title?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  servings?: number | null;
  yieldText?: string | null;
  prepTimeMinutes?: number | null;
  cookTimeMinutes?: number | null;
  totalTimeMinutes?: number | null;
  ingredients?:
    | {
        heading?: string | null;
        original: string;
        quantity?: number | null;
        quantityMax?: number | null;
        unit?: string | null;
        name?: string | null;
        qualifiers?: string | null;
        ingredient?: number | { id: number } | null;
        ingredientSource?: string | null;
      }[]
    | null;
  steps?: { heading?: string | null; text: string }[] | null;
  tags?: string[] | null;
  course?: string | null;
  cuisine?: string | null;
  occasion?: string | null;
  diets?: string[] | null;
  difficulty?: string | null;
  notes?: string | null;
  publisher?: string | null;
  creatorName?: string | null;
  instructionsHandoff?: boolean | null;
};

/** Reads RecipeContent from a stored Recipe or Capture draft document. */
export function recipeContentFromDoc(doc: StoredRecipeContent): RecipeContent {
  return normalizeRecipeContent({
    ...EMPTY_RECIPE_CONTENT,
    ...doc,
    ingredients: (doc.ingredients ?? []).map((ingredient) => ({
      heading: ingredient.heading ?? null,
      original: ingredient.original,
      quantity: ingredient.quantity ?? null,
      quantityMax: ingredient.quantityMax ?? null,
      unit: ingredient.unit ?? null,
      name: ingredient.name ?? null,
      qualifiers: ingredient.qualifiers ?? null,
      ingredient: ingredient.ingredient
        ? Number(relationshipId(ingredient.ingredient))
        : null,
      ingredientSource: ingredient.ingredientSource === "member" ? "member" : null,
    })),
    steps: doc.steps ?? [],
    tags: doc.tags ?? [],
    diets: (doc.diets ?? []) as RecipeContent["diets"],
    difficulty: (doc.difficulty ?? null) as RecipeContent["difficulty"],
    instructionsHandoff: doc.instructionsHandoff === true,
  });
}

/** Payload data for the shared content fields (image is handled separately). */
export function recipeContentData(content: RecipeContent) {
  return {
    title: content.title,
    description: content.description,
    imageUrl: content.imageUrl,
    servings: content.servings,
    yieldText: content.yieldText,
    prepTimeMinutes: content.prepTimeMinutes,
    cookTimeMinutes: content.cookTimeMinutes,
    totalTimeMinutes: content.totalTimeMinutes,
    ingredients: content.ingredients.map((ingredient) => ({ ...ingredient })),
    steps: content.steps.map((step) => ({ ...step })),
    tags: content.tags,
    course: content.course,
    cuisine: content.cuisine,
    occasion: content.occasion,
    diets: content.diets,
    difficulty: content.difficulty,
    notes: content.notes,
    publisher: content.publisher,
    creatorName: content.creatorName,
    instructionsHandoff: content.instructionsHandoff,
  };
}
