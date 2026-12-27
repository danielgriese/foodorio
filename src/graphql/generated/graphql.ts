/* eslint-disable */
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
import { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** The language a Household member reads Recipes in. */
export type AppLanguage =
  | 'DE'
  | 'EN';

export type CaptureDraft_LinkSearch_State =
  | 'blocked'
  | 'candidates'
  | 'failed'
  | 'found'
  | 'gated'
  | 'noWebsite'
  | 'notFound'
  | 'paywalled';

export type CaptureDraft_Course =
  | 'baking'
  | 'breakfast'
  | 'dessert'
  | 'drink'
  | 'main'
  | 'salad'
  | 'sauce'
  | 'side'
  | 'snack'
  | 'soup'
  | 'starter';

export type CaptureDraft_Cuisine =
  | 'american'
  | 'austrian'
  | 'british'
  | 'chinese'
  | 'easternEuropean'
  | 'french'
  | 'german'
  | 'greek'
  | 'indian'
  | 'italian'
  | 'japanese'
  | 'korean'
  | 'latinAmerican'
  | 'mediterranean'
  | 'mexican'
  | 'middleEastern'
  | 'northAfrican'
  | 'other'
  | 'scandinavian'
  | 'spanish'
  | 'thai'
  | 'turkish'
  | 'vietnamese';

export type CaptureDraft_Diets =
  | 'dairyFree'
  | 'glutenFree'
  | 'lowCarb'
  | 'vegan'
  | 'vegetarian';

export type CaptureDraft_Difficulty =
  | 'easy'
  | 'hard'
  | 'medium';

export type CaptureDraft_EstimatedFields =
  | 'cookTimeMinutes'
  | 'course'
  | 'cuisine'
  | 'diets'
  | 'difficulty'
  | 'occasion'
  | 'prepTimeMinutes'
  | 'servings'
  | 'totalTimeMinutes';

export type CaptureDraft_InstagramPlayback =
  | 'linkOnly'
  | 'notVideo'
  | 'playable';

export type CaptureDraft_Kind =
  | 'page'
  | 'photo'
  | 'text'
  | 'url';

export type CaptureDraft_Occasion =
  | 'dinnerParty'
  | 'weekday'
  | 'weekend';

export type CaptureDraft_Status =
  | 'failed'
  | 'processing'
  | 'ready';

export type HouseholdMembership_Language =
  | 'de'
  | 'en';

export type RecipeContentInput = {
  cookTimeMinutes?: number | null | undefined;
  course?: RecipeCourseInput | null | undefined;
  creatorName?: string | null | undefined;
  cuisine?: RecipeCuisineInput | null | undefined;
  description?: string | null | undefined;
  diets?: Array<RecipeDietInput> | null | undefined;
  difficulty?: RecipeDifficultyInput | null | undefined;
  imageUrl?: string | null | undefined;
  ingredients: Array<RecipeIngredientInput>;
  instructionsHandoff?: boolean | null | undefined;
  notes?: string | null | undefined;
  occasion?: RecipeOccasionInput | null | undefined;
  prepTimeMinutes?: number | null | undefined;
  publisher?: string | null | undefined;
  servings?: number | null | undefined;
  steps: Array<RecipeStepInput>;
  tags?: Array<string> | null | undefined;
  title: string;
  totalTimeMinutes?: number | null | undefined;
  yieldText?: string | null | undefined;
};

export type RecipeCourseInput =
  | 'baking'
  | 'breakfast'
  | 'dessert'
  | 'drink'
  | 'main'
  | 'salad'
  | 'sauce'
  | 'side'
  | 'snack'
  | 'soup'
  | 'starter';

export type RecipeCuisineInput =
  | 'american'
  | 'austrian'
  | 'british'
  | 'chinese'
  | 'easternEuropean'
  | 'french'
  | 'german'
  | 'greek'
  | 'indian'
  | 'italian'
  | 'japanese'
  | 'korean'
  | 'latinAmerican'
  | 'mediterranean'
  | 'mexican'
  | 'middleEastern'
  | 'northAfrican'
  | 'other'
  | 'scandinavian'
  | 'spanish'
  | 'thai'
  | 'turkish'
  | 'vietnamese';

export type RecipeDietInput =
  | 'dairyFree'
  | 'glutenFree'
  | 'lowCarb'
  | 'vegan'
  | 'vegetarian';

export type RecipeDifficultyInput =
  | 'easy'
  | 'hard'
  | 'medium';

/** How several included ingredients combine. ANY (default): a Recipe uses at least one, Recipes that use more come first. ALL: a Recipe uses every one. */
export type RecipeIncludeMode =
  | 'ALL'
  | 'ANY';

/** Send only `original` to let Foodorio parse the line; send the parsed fields to keep them. */
export type RecipeIngredientInput = {
  heading?: string | null | undefined;
  /** A Household member's chosen Ingredient id. Only used with ingredientSource MEMBER; null clears the mapping. */
  ingredient?: number | null | undefined;
  ingredientSource?: RecipeIngredientSourceInput | null | undefined;
  name?: string | null | undefined;
  original: string;
  qualifiers?: string | null | undefined;
  quantity?: number | null | undefined;
  quantityMax?: number | null | undefined;
  unit?: string | null | undefined;
};

export type RecipeIngredientSourceInput =
  | 'MEMBER';

export type RecipeJudgmentInput =
  | 'DISCARDED'
  | 'FAVORITE'
  | 'NEUTRAL';

export type RecipeLibraryQueryInput = {
  cookSoon?: boolean | null | undefined;
  courses?: Array<string> | null | undefined;
  cuisines?: Array<string> | null | undefined;
  diets?: Array<string> | null | undefined;
  difficulties?: Array<string> | null | undefined;
  dishTypes?: Array<string> | null | undefined;
  excludeIngredients?: Array<string> | null | undefined;
  /** A Recipe folder id: only Recipes in that folder. Discarded Recipes show only in the Discarded view. */
  folder?: number | null | undefined;
  hasImage?: boolean | null | undefined;
  includeIngredients?: Array<string> | null | undefined;
  includeMode?: RecipeIncludeMode | null | undefined;
  occasions?: Array<string> | null | undefined;
  /** A calendar date, YYYY-MM-DD: only Recipes whose next uncooked Planned Recipe is on that date. */
  plannedOn?: string | null | undefined;
  sort?: RecipeLibrarySort | null | undefined;
  sources?: Array<string> | null | undefined;
  tags?: Array<string> | null | undefined;
  text?: string | null | undefined;
  totalTime?: RecipeTotalTimeRange | null | undefined;
  view: RecipeLibraryView;
};

export type RecipeLibrarySort =
  | 'MOST_WANTED'
  | 'NEWEST'
  | 'RECENTLY_COOKED'
  | 'SHORTEST_TIME'
  | 'TITLE';

export type RecipeLibraryView =
  | 'ALL'
  | 'COOKED_RECENTLY'
  | 'DISCARDED'
  | 'FAVORITES'
  | 'TRY';

export type RecipeOccasionInput =
  | 'dinnerParty'
  | 'weekday'
  | 'weekend';

export type RecipeStepInput = {
  heading?: string | null | undefined;
  text: string;
};

export type RecipeTotalTimeRange =
  | 'GT60'
  | 'LE15'
  | 'LE30'
  | 'LE45'
  | 'LE60';

export type Recipe_Ingredients_IngredientSource =
  | 'auto'
  | 'member';

export type Recipe_Course =
  | 'baking'
  | 'breakfast'
  | 'dessert'
  | 'drink'
  | 'main'
  | 'salad'
  | 'sauce'
  | 'side'
  | 'snack'
  | 'soup'
  | 'starter';

export type Recipe_Cuisine =
  | 'american'
  | 'austrian'
  | 'british'
  | 'chinese'
  | 'easternEuropean'
  | 'french'
  | 'german'
  | 'greek'
  | 'indian'
  | 'italian'
  | 'japanese'
  | 'korean'
  | 'latinAmerican'
  | 'mediterranean'
  | 'mexican'
  | 'middleEastern'
  | 'northAfrican'
  | 'other'
  | 'scandinavian'
  | 'spanish'
  | 'thai'
  | 'turkish'
  | 'vietnamese';

export type Recipe_Diets =
  | 'dairyFree'
  | 'glutenFree'
  | 'lowCarb'
  | 'vegan'
  | 'vegetarian';

export type Recipe_Difficulty =
  | 'easy'
  | 'hard'
  | 'medium';

export type Recipe_EstimatedFields =
  | 'cookTimeMinutes'
  | 'course'
  | 'cuisine'
  | 'diets'
  | 'difficulty'
  | 'occasion'
  | 'prepTimeMinutes'
  | 'servings'
  | 'totalTimeMinutes';

export type Recipe_Judgment =
  | 'discarded'
  | 'favorite'
  | 'neutral';

export type Recipe_Occasion =
  | 'dinnerParty'
  | 'weekday'
  | 'weekend';

export type Source_InstagramPlayback =
  | 'linkOnly'
  | 'notVideo'
  | 'playable';

export type Source_Kind =
  | 'manual'
  | 'photo'
  | 'text'
  | 'url';

export type TranslateRecipeStatus =
  | 'REUSED'
  | 'SAME_LANGUAGE'
  | 'TRANSLATED';

export type VoiceFilterStatus =
  | 'APPLIED'
  | 'NOTHING_UNDERSTOOD';

export type WineEstimateField =
  | 'appellation'
  | 'country'
  | 'grapes'
  | 'region'
  | 'style';

export type WineGrapeInput = {
  grapeKey?: string | null | undefined;
  name: string;
  share?: number | null | undefined;
};

export type WineInput = {
  appellation?: string | null | undefined;
  country?: string | null | undefined;
  estimates?: Array<WineEstimateField> | null | undefined;
  grapes?: Array<WineGrapeInput> | null | undefined;
  name?: string | null | undefined;
  producer: string;
  region?: string | null | undefined;
  style?: WineStyle | null | undefined;
};

export type WineJudgment =
  | 'favorite'
  | 'good'
  | 'notForUs'
  | 'unrated';

export type WineNoteInput = {
  notedOn?: string | null | undefined;
  place?: string | null | undefined;
  text?: string | null | undefined;
  vintage?: number | null | undefined;
};

export type WinePurchaseInput = {
  count: number;
  pricePerBottle?: number | null | undefined;
  purchasedOn?: string | null | undefined;
  /** A new name creates the Shop. */
  shopName?: string | null | undefined;
  vintage?: number | null | undefined;
};

export type WineStyle =
  | 'fortified'
  | 'orange'
  | 'red'
  | 'rose'
  | 'sparkling'
  | 'sweet'
  | 'white';

export type CaptureDraftContentFieldsFragment = { title: string | null, description: string | null, imageUrl: string | null, servings: number | null, yieldText: string | null, prepTimeMinutes: number | null, cookTimeMinutes: number | null, totalTimeMinutes: number | null, tags: Array<string> | null, course: CaptureDraft_Course | null, cuisine: CaptureDraft_Cuisine | null, occasion: CaptureDraft_Occasion | null, diets: Array<CaptureDraft_Diets> | null, difficulty: CaptureDraft_Difficulty | null, estimatedFields: Array<CaptureDraft_EstimatedFields> | null, notes: string | null, publisher: string | null, creatorName: string | null, instructionsHandoff: boolean | null, image: { id: number, url: string | null, alt: string | null, sizes: { hero: { url: string | null } | null } | null } | null, ingredients: Array<{ id: string | null, heading: string | null, original: string | null, quantity: number | null, quantityMax: number | null, unit: string | null, name: string | null, qualifiers: string | null }> | null, steps: Array<{ id: string | null, heading: string | null, text: string | null }> | null };

export type PendingCapturesQueryVariables = Exact<{ [key: string]: never; }>;


export type PendingCapturesQuery = { CaptureDrafts: { totalDocs: number, docs: Array<{ id: number, status: CaptureDraft_Status, title: string | null, sourceUrl: string | null, normalizedUrl: string | null, kind: CaptureDraft_Kind | null, errorMessage: string | null, createdAt: unknown, imageUrl: string | null, image: { id: number, url: string | null, sizes: { card: { url: string | null } | null } | null } | null }> } | null };

export type CaptureDraftDetailQueryVariables = Exact<{
  id: number;
}>;


export type CaptureDraftDetailQuery = { CaptureDraft: { id: number, status: CaptureDraft_Status, sourceUrl: string | null, normalizedUrl: string | null, linkedUrl: string | null, creatorHandle: string | null, videoUrl: string | null, instagramPlayback: CaptureDraft_InstagramPlayback | null, attempt: number, extractionMethod: string | null, warnings: Array<string> | null, errorMessage: string | null, kind: CaptureDraft_Kind | null, sourcePage: string | null, title: string | null, description: string | null, imageUrl: string | null, servings: number | null, yieldText: string | null, prepTimeMinutes: number | null, cookTimeMinutes: number | null, totalTimeMinutes: number | null, tags: Array<string> | null, course: CaptureDraft_Course | null, cuisine: CaptureDraft_Cuisine | null, occasion: CaptureDraft_Occasion | null, diets: Array<CaptureDraft_Diets> | null, difficulty: CaptureDraft_Difficulty | null, estimatedFields: Array<CaptureDraft_EstimatedFields> | null, notes: string | null, publisher: string | null, creatorName: string | null, instructionsHandoff: boolean | null, folders: Array<{ id: number, name: string }> | null, recipe: { id: number, title: string } | null, linkSearch: { state: CaptureDraft_LinkSearch_State | null, message: string | null, site: string | null, handle: string | null, dishName: string | null, fetches: number | null, durationMs: number | null, candidates: Array<{ id: string | null, url: string | null, title: string | null }> | null } | null, photos: Array<{ id: number, url: string | null, alt: string | null, sizes: { card: { url: string | null } | null, hero: { url: string | null } | null } | null }> | null, image: { id: number, url: string | null, alt: string | null, sizes: { hero: { url: string | null } | null } | null } | null, ingredients: Array<{ id: string | null, heading: string | null, original: string | null, quantity: number | null, quantityMax: number | null, unit: string | null, name: string | null, qualifiers: string | null }> | null, steps: Array<{ id: string | null, heading: string | null, text: string | null }> | null } | null };

export type SubmitCaptureMutationVariables = Exact<{
  url: string;
}>;


export type SubmitCaptureMutation = { submitCapture: { draftId: number | null, recipeId: number | null } };

export type CaptureRecipeSourceMutationVariables = Exact<{
  recipeId: number;
}>;


export type CaptureRecipeSourceMutation = { captureRecipeSource: { draftId: number | null, recipeId: number | null } };

export type ReadRecipeVideoMutationVariables = Exact<{
  recipeId: number;
}>;


export type ReadRecipeVideoMutation = { readRecipeVideo: { draftId: number | null, recipeId: number | null } };

export type FetchRecipeVideoMutationVariables = Exact<{
  recipeId: number;
}>;


export type FetchRecipeVideoMutation = { fetchRecipeVideo: { id: number } };

export type CheckInstagramPlaybackMutationVariables = Exact<{
  recipeId: number;
}>;


export type CheckInstagramPlaybackMutation = { checkInstagramPlayback: { id: number, source: { id: number, instagramPlayback: Source_InstagramPlayback | null } | null, alsoSeenOn: Array<{ id: number, instagramPlayback: Source_InstagramPlayback | null }> | null } };

export type RetryCaptureMutationVariables = Exact<{
  draftId: number;
}>;


export type RetryCaptureMutation = { retryCapture: { id: number, status: CaptureDraft_Status } };

export type DeleteCaptureMutationVariables = Exact<{
  draftId: number;
}>;


export type DeleteCaptureMutation = { deleteCapture: boolean };

export type ConfirmCaptureMutationVariables = Exact<{
  draftId: number;
  content: RecipeContentInput;
  addToTryQueue: boolean;
  heroPhotoId?: number | null | undefined;
  sourcePage?: string | null | undefined;
}>;


export type ConfirmCaptureMutation = { confirmCapture: { id: number } };

export type SubmitTextCaptureMutationVariables = Exact<{
  text: string;
  url?: string | null | undefined;
}>;


export type SubmitTextCaptureMutation = { submitTextCapture: { draftId: number | null, recipeId: number | null } };

export type ProvidePastedTextMutationVariables = Exact<{
  draftId: number;
  text: string;
}>;


export type ProvidePastedTextMutation = { providePastedText: { id: number, status: CaptureDraft_Status } };

export type CreateRecipeMutationVariables = Exact<{
  content: RecipeContentInput;
  addToTryQueue: boolean;
}>;


export type CreateRecipeMutation = { createRecipe: { id: number } };

export type SubmitPageCaptureMutationVariables = Exact<{
  url: string;
  html: string;
  image?: string | null | undefined;
  imageUrl?: string | null | undefined;
}>;


export type SubmitPageCaptureMutation = { submitPageCapture: { draftId: number | null, recipeId: number | null } };

export type PickCaptureCandidateMutationVariables = Exact<{
  draftId: number;
  url: string;
}>;


export type PickCaptureCandidateMutation = { pickCaptureCandidate: { id: number, status: CaptureDraft_Status } };

export type SearchCreatorWebsiteMutationVariables = Exact<{
  draftId: number;
  website: string;
}>;


export type SearchCreatorWebsiteMutation = { searchCreatorWebsite: { id: number, status: CaptureDraft_Status } };

export type SetCookSoonVoteMutationVariables = Exact<{
  recipeId: number;
  wanted: boolean;
}>;


export type SetCookSoonVoteMutation = { setCookSoonVote: { id: number, cookSoonVoters: Array<string> | null, cookSoonVotedByMe: boolean | null } };

export type PlannedRecipeFieldsFragment = { id: number, plannedOn: unknown, cooking: { id: number } | null, recipe: { id: number, title: string, translatedTitle: string | null, judgment: Recipe_Judgment, course: Recipe_Course | null, totalTimeMinutes: number | null, imageUrl: string | null, image: { id: number, url: string | null, alt: string | null, sizes: { card: { url: string | null } | null } | null } | null } | null };

export type MealPlanQueryVariables = Exact<{
  from: unknown;
  to: unknown;
}>;


export type MealPlanQuery = { PlannedRecipes: { docs: Array<{ id: number, plannedOn: unknown, cooking: { id: number } | null, recipe: { id: number, title: string, translatedTitle: string | null, judgment: Recipe_Judgment, course: Recipe_Course | null, totalTimeMinutes: number | null, imageUrl: string | null, image: { id: number, url: string | null, alt: string | null, sizes: { card: { url: string | null } | null } | null } | null } | null }> } | null };

export type PlanRecipeMutationVariables = Exact<{
  recipeId: number;
  date: string;
}>;


export type PlanRecipeMutation = { planRecipe: { id: number, plannedOn: unknown } };

export type MovePlannedRecipeMutationVariables = Exact<{
  plannedRecipeId: number;
  date: string;
}>;


export type MovePlannedRecipeMutation = { movePlannedRecipe: { id: number, plannedOn: unknown } };

export type RemovePlannedRecipeMutationVariables = Exact<{
  plannedRecipeId: number;
}>;


export type RemovePlannedRecipeMutation = { removePlannedRecipe: boolean };

export type ConfirmPlannedCookingMutationVariables = Exact<{
  plannedRecipeId: number;
  timeZone: string;
}>;


export type ConfirmPlannedCookingMutation = { confirmPlannedCooking: { id: number, cookedOn: string, undoToken: string } };

export type QuickPicksQueryVariables = Exact<{
  limit?: number | null | undefined;
  exclude?: Array<number> | number | null | undefined;
}>;


export type QuickPicksQuery = { quickPicks: Array<{ id: number, title: string, translatedTitle: string | null, linkOnly: boolean | null, judgment: Recipe_Judgment, inTryQueue: boolean, createdAt: unknown, unseen: boolean | null, lastCookedOn: unknown, cookingCount: number | null, cookSoonVoters: Array<string> | null, cookSoonVotedByMe: boolean | null, plannedOn: unknown, includeTermsUsed: Array<string> | null, imageUrl: string | null, servings: number | null, totalTimeMinutes: number | null, course: Recipe_Course | null, occasion: Recipe_Occasion | null, diets: Array<Recipe_Diets> | null, estimatedFields: Array<Recipe_EstimatedFields> | null, publisher: string | null, source: { id: number, url: string | null, videoUrl: string | null, instagramPlayback: Source_InstagramPlayback | null, kind: Source_Kind | null, page: string | null, normalizedUrl: string | null } | null, alsoSeenOn: Array<{ id: number, url: string | null, normalizedUrl: string | null, videoUrl: string | null, instagramPlayback: Source_InstagramPlayback | null }> | null, image: { id: number, url: string | null, alt: string | null, sizes: { card: { url: string | null, width: number | null, height: number | null } | null } | null } | null }> };

export type AddHouseholdMemberMutationVariables = Exact<{
  displayName: string;
}>;


export type AddHouseholdMemberMutation = { addHouseholdMember: { membershipId: number, displayName: string, accessPath: string } };

export type RegenerateMemberAccessLinkMutationVariables = Exact<{
  membershipId: number;
}>;


export type RegenerateMemberAccessLinkMutation = { regenerateMemberAccessLink: { membershipId: number, displayName: string, accessPath: string } };

export type RemoveHouseholdMemberMutationVariables = Exact<{
  membershipId: number;
}>;


export type RemoveHouseholdMemberMutation = { removeHouseholdMember: boolean };

export type IngredientSearchQueryVariables = Exact<{
  query: string;
  limit?: number | null | undefined;
}>;


export type IngredientSearchQuery = { ingredientSearch: Array<{ id: number, label: string, labelDe: string, labelEn: string, category: string }> };

export type HouseholdIngredientsQueryVariables = Exact<{ [key: string]: never; }>;


export type HouseholdIngredientsQuery = { householdIngredients: Array<{ recipeCount: number, ingredient: { id: number, label: string, labelDe: string, labelEn: string, category: string } }> };

export type SuggestRecipeIngredientsMutationVariables = Exact<{
  recipeId: number;
}>;


export type SuggestRecipeIngredientsMutation = { suggestRecipeIngredients: { mapped: number, suggestions: Array<{ original: string, ingredient: { id: number, label: string, labelDe: string } }> } };

export type RecipeFolderFieldsFragment = { id: number, name: string };

export type RecipeFoldersQueryVariables = Exact<{ [key: string]: never; }>;


export type RecipeFoldersQuery = { recipeFolders: Array<{ id: number, name: string, recipeCount: number }> };

export type CreateRecipeFolderMutationVariables = Exact<{
  name: string;
}>;


export type CreateRecipeFolderMutation = { createRecipeFolder: { id: number, name: string } };

export type RenameRecipeFolderMutationVariables = Exact<{
  folderId: number;
  name: string;
}>;


export type RenameRecipeFolderMutation = { renameRecipeFolder: { id: number, name: string } };

export type DeleteRecipeFolderMutationVariables = Exact<{
  folderId: number;
}>;


export type DeleteRecipeFolderMutation = { deleteRecipeFolder: boolean };

export type SetRecipeFoldersMutationVariables = Exact<{
  recipeId: number;
  folderIds: Array<number> | number;
}>;


export type SetRecipeFoldersMutation = { setRecipeFolders: { id: number, folders: Array<{ id: number, name: string }> | null } };

export type SetCaptureDraftFoldersMutationVariables = Exact<{
  draftId: number;
  folderIds: Array<number> | number;
}>;


export type SetCaptureDraftFoldersMutation = { setCaptureDraftFolders: { id: number, folders: Array<{ id: number, name: string }> | null } };

export type MeQueryVariables = Exact<{ [key: string]: never; }>;


export type MeQuery = { meProductAccess: { user: { membership: { id: number, displayName: string, language: HouseholdMembership_Language | null, household: { id: number } | null } | null } | null } | null, HouseholdMemberships: { docs: Array<{ id: number, displayName: string, createdAt: unknown, endedAt: unknown }> } | null };

export type RecipeCardFieldsFragment = { id: number, title: string, translatedTitle: string | null, linkOnly: boolean | null, judgment: Recipe_Judgment, inTryQueue: boolean, createdAt: unknown, unseen: boolean | null, lastCookedOn: unknown, cookingCount: number | null, cookSoonVoters: Array<string> | null, cookSoonVotedByMe: boolean | null, plannedOn: unknown, includeTermsUsed: Array<string> | null, imageUrl: string | null, servings: number | null, totalTimeMinutes: number | null, course: Recipe_Course | null, occasion: Recipe_Occasion | null, diets: Array<Recipe_Diets> | null, estimatedFields: Array<Recipe_EstimatedFields> | null, publisher: string | null, image: { id: number, url: string | null, alt: string | null, sizes: { card: { url: string | null, width: number | null, height: number | null } | null } | null } | null, source: { id: number, kind: Source_Kind | null, page: string | null, normalizedUrl: string | null } | null };

export type FacetOptionFieldsFragment = { value: string, label: string, count: number };

export type RecipeLibraryFacetsFieldsFragment = { withImage: number, cookSoon: number, views: Array<{ value: string, label: string, count: number }>, courses: Array<{ value: string, label: string, count: number }>, cuisines: Array<{ value: string, label: string, count: number }>, occasions: Array<{ value: string, label: string, count: number }>, dishTypes: Array<{ value: string, label: string, count: number }>, mainIngredients: Array<{ value: string, label: string, count: number }>, diets: Array<{ value: string, label: string, count: number }>, difficulties: Array<{ value: string, label: string, count: number }>, totalTimes: Array<{ value: string, label: string, count: number }>, sources: Array<{ value: string, label: string, count: number }>, tags: Array<{ value: string, label: string, count: number }>, ingredients: Array<{ value: string, label: string, count: number }> };

export type RecipeLibrarySearchQueryVariables = Exact<{
  query: RecipeLibraryQueryInput;
  visitId?: string | null | undefined;
  limit?: number | null | undefined;
}>;


export type RecipeLibrarySearchQuery = { recipeLibrarySearch: { totalCount: number, recipes: Array<{ id: number, title: string, translatedTitle: string | null, linkOnly: boolean | null, judgment: Recipe_Judgment, inTryQueue: boolean, createdAt: unknown, unseen: boolean | null, lastCookedOn: unknown, cookingCount: number | null, cookSoonVoters: Array<string> | null, cookSoonVotedByMe: boolean | null, plannedOn: unknown, includeTermsUsed: Array<string> | null, imageUrl: string | null, servings: number | null, totalTimeMinutes: number | null, course: Recipe_Course | null, occasion: Recipe_Occasion | null, diets: Array<Recipe_Diets> | null, estimatedFields: Array<Recipe_EstimatedFields> | null, publisher: string | null, image: { id: number, url: string | null, alt: string | null, sizes: { card: { url: string | null, width: number | null, height: number | null } | null } | null } | null, source: { id: number, kind: Source_Kind | null, page: string | null, normalizedUrl: string | null } | null }>, facets: { withImage: number, cookSoon: number, views: Array<{ value: string, label: string, count: number }>, courses: Array<{ value: string, label: string, count: number }>, cuisines: Array<{ value: string, label: string, count: number }>, occasions: Array<{ value: string, label: string, count: number }>, dishTypes: Array<{ value: string, label: string, count: number }>, mainIngredients: Array<{ value: string, label: string, count: number }>, diets: Array<{ value: string, label: string, count: number }>, difficulties: Array<{ value: string, label: string, count: number }>, totalTimes: Array<{ value: string, label: string, count: number }>, sources: Array<{ value: string, label: string, count: number }>, tags: Array<{ value: string, label: string, count: number }>, ingredients: Array<{ value: string, label: string, count: number }> } } };

export type StartTryQueueVisitMutationVariables = Exact<{
  visitId: string;
}>;


export type StartTryQueueVisitMutation = { startTryQueueVisit: boolean };

export type ConfirmCookingMutationVariables = Exact<{
  recipeId: number;
  timeZone: string;
}>;


export type ConfirmCookingMutation = { confirmCooking: { id: number, cookedOn: string, undoToken: string } };

export type UndoCookingMutationVariables = Exact<{
  recipeId: number;
  undoToken: string;
}>;


export type UndoCookingMutation = { undoCooking: { id: number, inTryQueue: boolean } };

export type SetRecipeJudgmentMutationVariables = Exact<{
  recipeId: number;
  judgment: RecipeJudgmentInput;
}>;


export type SetRecipeJudgmentMutation = { setRecipeJudgment: { id: number, judgment: Recipe_Judgment, inTryQueue: boolean } };

export type RecipeContentFieldsFragment = { title: string, description: string | null, imageUrl: string | null, servings: number | null, yieldText: string | null, prepTimeMinutes: number | null, cookTimeMinutes: number | null, totalTimeMinutes: number | null, tags: Array<string> | null, course: Recipe_Course | null, cuisine: Recipe_Cuisine | null, occasion: Recipe_Occasion | null, diets: Array<Recipe_Diets> | null, difficulty: Recipe_Difficulty | null, estimatedFields: Array<Recipe_EstimatedFields> | null, notes: string | null, publisher: string | null, creatorName: string | null, instructionsHandoff: boolean | null, image: { id: number, url: string | null, alt: string | null, sizes: { hero: { url: string | null } | null } | null } | null, ingredients: Array<{ id: string | null, heading: string | null, original: string | null, quantity: number | null, quantityMax: number | null, unit: string | null, name: string | null, qualifiers: string | null, ingredientSource: Recipe_Ingredients_IngredientSource | null, ingredient: { id: number, label: string | null } | null }> | null, steps: Array<{ id: string | null, heading: string | null, text: string | null }> | null };

export type RecipeDetailQueryVariables = Exact<{
  id: number;
}>;


export type RecipeDetailQuery = { recipe: { id: number, linkOnly: boolean | null, judgment: Recipe_Judgment, inTryQueue: boolean, createdAt: unknown, lastCookedOn: unknown, cookingCount: number | null, cookSoonVoters: Array<string> | null, cookSoonVotedByMe: boolean | null, plannedOn: unknown, title: string, description: string | null, imageUrl: string | null, servings: number | null, yieldText: string | null, prepTimeMinutes: number | null, cookTimeMinutes: number | null, totalTimeMinutes: number | null, tags: Array<string> | null, course: Recipe_Course | null, cuisine: Recipe_Cuisine | null, occasion: Recipe_Occasion | null, diets: Array<Recipe_Diets> | null, difficulty: Recipe_Difficulty | null, estimatedFields: Array<Recipe_EstimatedFields> | null, notes: string | null, publisher: string | null, creatorName: string | null, instructionsHandoff: boolean | null, folders: Array<{ id: number, name: string }> | null, source: { id: number, kind: Source_Kind | null, page: string | null, url: string | null, normalizedUrl: string | null, creatorHandle: string | null, videoUrl: string | null, videoDurationSeconds: number | null, videoBytes: number | null, videoReadAt: unknown, instagramPlayback: Source_InstagramPlayback | null } | null, alsoSeenOn: Array<{ id: number, kind: Source_Kind | null, url: string | null, normalizedUrl: string | null, creatorHandle: string | null, videoUrl: string | null, videoDurationSeconds: number | null, videoBytes: number | null, videoReadAt: unknown, instagramPlayback: Source_InstagramPlayback | null }> | null, image: { id: number, url: string | null, alt: string | null, sizes: { hero: { url: string | null } | null } | null } | null, ingredients: Array<{ id: string | null, heading: string | null, original: string | null, quantity: number | null, quantityMax: number | null, unit: string | null, name: string | null, qualifiers: string | null, ingredientSource: Recipe_Ingredients_IngredientSource | null, ingredient: { id: number, label: string | null } | null }> | null, steps: Array<{ id: string | null, heading: string | null, text: string | null }> | null } };

export type UpdateRecipeMutationVariables = Exact<{
  recipeId: number;
  content: RecipeContentInput;
}>;


export type UpdateRecipeMutation = { updateRecipe: { id: number } };

export type RecipeTranslationStateFieldsFragment = { recipeId: number, memberLanguage: AppLanguage, recipeLanguage: string | null, canTranslate: boolean, stale: boolean, translating: boolean, translation: { language: AppLanguage, sourceLanguage: string | null, title: string, description: string | null, notes: string | null, translatedAt: string, ingredients: Array<{ heading: string | null, text: string, name: string | null, qualifiers: string | null, keptOriginal: boolean }>, steps: Array<{ heading: string | null, text: string, keptOriginal: boolean }> } | null };

export type RecipeTranslationQueryVariables = Exact<{
  recipeId: number;
}>;


export type RecipeTranslationQuery = { recipeTranslation: { recipeId: number, memberLanguage: AppLanguage, recipeLanguage: string | null, canTranslate: boolean, stale: boolean, translating: boolean, translation: { language: AppLanguage, sourceLanguage: string | null, title: string, description: string | null, notes: string | null, translatedAt: string, ingredients: Array<{ heading: string | null, text: string, name: string | null, qualifiers: string | null, keptOriginal: boolean }>, steps: Array<{ heading: string | null, text: string, keptOriginal: boolean }> } | null } };

export type TranslateRecipeMutationVariables = Exact<{
  recipeId: number;
}>;


export type TranslateRecipeMutation = { translateRecipe: { status: TranslateRecipeStatus, state: { recipeId: number, memberLanguage: AppLanguage, recipeLanguage: string | null, canTranslate: boolean, stale: boolean, translating: boolean, translation: { language: AppLanguage, sourceLanguage: string | null, title: string, description: string | null, notes: string | null, translatedAt: string, ingredients: Array<{ heading: string | null, text: string, name: string | null, qualifiers: string | null, keptOriginal: boolean }>, steps: Array<{ heading: string | null, text: string, keptOriginal: boolean }> } | null } } };

export type SetMyLanguageMutationVariables = Exact<{
  language: AppLanguage;
}>;


export type SetMyLanguageMutation = { setMyLanguage: AppLanguage };

export type MyShareTokenQueryVariables = Exact<{ [key: string]: never; }>;


export type MyShareTokenQuery = { myShareToken: { createdAt: string, lastUsedAt: string | null } | null };

export type CreateShareTokenMutationVariables = Exact<{ [key: string]: never; }>;


export type CreateShareTokenMutation = { createShareToken: { token: string, createdAt: string, lastUsedAt: string | null } };

export type RemoveShareTokenMutationVariables = Exact<{ [key: string]: never; }>;


export type RemoveShareTokenMutation = { removeShareToken: boolean };

export type VoiceFilterMutationVariables = Exact<{
  audio: string;
  mimeType: string;
  filters: string;
}>;


export type VoiceFilterMutation = { voiceFilter: { status: VoiceFilterStatus, heard: string | null, filters: string | null } };

export type WineCollectionQueryVariables = Exact<{ [key: string]: never; }>;


export type WineCollectionQuery = { wineCollection: { wines: Array<{ id: number, producer: string, name: string | null, style: WineStyle | null, region: string | null, country: string | null, appellation: string | null, judgment: WineJudgment, estimates: Array<WineEstimateField>, imageUrl: string | null, largeImageUrl: string | null, backImageUrl: string | null, createdAt: string, grapes: Array<{ name: string, share: number | null, grapeKey: string | null, grapeName: string | null }>, bottles: Array<{ id: number, vintage: number | null, takenOutOn: string | null }>, purchases: Array<{ id: number, count: number, vintage: number | null, shopId: number | null, pricePerBottle: number | null, purchasedOn: string | null }>, notes: Array<{ id: number, text: string | null, vintage: number | null, notedOn: string | null, place: string | null, author: string | null, mine: boolean }> }>, shops: Array<{ id: number, name: string, url: string | null }> } };

export type WineFieldsFragment = { id: number, producer: string, name: string | null, style: WineStyle | null, region: string | null, country: string | null, appellation: string | null, judgment: WineJudgment, estimates: Array<WineEstimateField>, imageUrl: string | null, largeImageUrl: string | null, backImageUrl: string | null, createdAt: string, grapes: Array<{ name: string, share: number | null, grapeKey: string | null, grapeName: string | null }>, bottles: Array<{ id: number, vintage: number | null, takenOutOn: string | null }>, purchases: Array<{ id: number, count: number, vintage: number | null, shopId: number | null, pricePerBottle: number | null, purchasedOn: string | null }>, notes: Array<{ id: number, text: string | null, vintage: number | null, notedOn: string | null, place: string | null, author: string | null, mine: boolean }> };

export type UpdateWineMutationVariables = Exact<{
  wineId: number;
  wine: WineInput;
}>;


export type UpdateWineMutation = { updateWine: boolean };

export type SetWineJudgmentMutationVariables = Exact<{
  wineId: number;
  judgment: WineJudgment;
}>;


export type SetWineJudgmentMutation = { setWineJudgment: boolean };

export type MergeWinesMutationVariables = Exact<{
  fromId: number;
  intoId: number;
}>;


export type MergeWinesMutation = { mergeWines: boolean };

export type DeleteWineMutationVariables = Exact<{
  wineId: number;
}>;


export type DeleteWineMutation = { deleteWine: boolean };

export type AddWinePurchaseMutationVariables = Exact<{
  wineId: number;
  purchase: WinePurchaseInput;
}>;


export type AddWinePurchaseMutation = { addWinePurchase: boolean };

export type UpdateWinePurchaseMutationVariables = Exact<{
  purchaseId: number;
  purchase: WinePurchaseInput;
}>;


export type UpdateWinePurchaseMutation = { updateWinePurchase: boolean };

export type DeleteWinePurchaseMutationVariables = Exact<{
  purchaseId: number;
}>;


export type DeleteWinePurchaseMutation = { deleteWinePurchase: boolean };

export type TakeOutBottleMutationVariables = Exact<{
  wineId: number;
  vintage?: number | null | undefined;
  takenOutOn?: string | null | undefined;
}>;


export type TakeOutBottleMutation = { takeOutBottle: number };

export type PutBottleBackMutationVariables = Exact<{
  bottleId: number;
}>;


export type PutBottleBackMutation = { putBottleBack: boolean };

export type AddWineNoteMutationVariables = Exact<{
  wineId: number;
  note: WineNoteInput;
}>;


export type AddWineNoteMutation = { addWineNote: boolean };

export type DeleteWineNoteMutationVariables = Exact<{
  noteId: number;
}>;


export type DeleteWineNoteMutation = { deleteWineNote: boolean };

export type UpdateWineShopMutationVariables = Exact<{
  shopId: number;
  url?: string | null | undefined;
}>;


export type UpdateWineShopMutation = { updateWineShop: boolean };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}
export const CaptureDraftContentFieldsFragmentDoc = new TypedDocumentString(`
    fragment CaptureDraftContentFields on CaptureDraft {
  title
  description
  image {
    id
    url
    alt
    sizes {
      hero {
        url
      }
    }
  }
  imageUrl
  servings
  yieldText
  prepTimeMinutes
  cookTimeMinutes
  totalTimeMinutes
  ingredients {
    id
    heading
    original
    quantity
    quantityMax
    unit
    name
    qualifiers
  }
  steps {
    id
    heading
    text
  }
  tags
  course
  cuisine
  occasion
  diets
  difficulty
  estimatedFields
  notes
  publisher
  creatorName
  instructionsHandoff
}
    `, {"fragmentName":"CaptureDraftContentFields"}) as unknown as TypedDocumentString<CaptureDraftContentFieldsFragment, unknown>;
export const PlannedRecipeFieldsFragmentDoc = new TypedDocumentString(`
    fragment PlannedRecipeFields on PlannedRecipe {
  id
  plannedOn
  cooking {
    id
  }
  recipe {
    id
    title
    translatedTitle
    judgment
    course
    totalTimeMinutes
    image {
      id
      url
      alt
      sizes {
        card {
          url
        }
      }
    }
    imageUrl
  }
}
    `, {"fragmentName":"PlannedRecipeFields"}) as unknown as TypedDocumentString<PlannedRecipeFieldsFragment, unknown>;
export const RecipeFolderFieldsFragmentDoc = new TypedDocumentString(`
    fragment RecipeFolderFields on RecipeFolder {
  id
  name
}
    `, {"fragmentName":"RecipeFolderFields"}) as unknown as TypedDocumentString<RecipeFolderFieldsFragment, unknown>;
export const RecipeCardFieldsFragmentDoc = new TypedDocumentString(`
    fragment RecipeCardFields on Recipe {
  id
  title
  translatedTitle
  linkOnly
  judgment
  inTryQueue
  createdAt
  unseen
  lastCookedOn
  cookingCount
  cookSoonVoters
  cookSoonVotedByMe
  plannedOn
  includeTermsUsed
  image {
    id
    url
    alt
    sizes {
      card {
        url
        width
        height
      }
    }
  }
  imageUrl
  servings
  totalTimeMinutes
  course
  occasion
  diets
  estimatedFields
  publisher
  source {
    id
    kind
    page
    normalizedUrl
  }
}
    `, {"fragmentName":"RecipeCardFields"}) as unknown as TypedDocumentString<RecipeCardFieldsFragment, unknown>;
export const FacetOptionFieldsFragmentDoc = new TypedDocumentString(`
    fragment FacetOptionFields on RecipeLibraryFacetOption {
  value
  label
  count
}
    `, {"fragmentName":"FacetOptionFields"}) as unknown as TypedDocumentString<FacetOptionFieldsFragment, unknown>;
export const RecipeLibraryFacetsFieldsFragmentDoc = new TypedDocumentString(`
    fragment RecipeLibraryFacetsFields on RecipeLibraryFacets {
  views {
    ...FacetOptionFields
  }
  courses {
    ...FacetOptionFields
  }
  cuisines {
    ...FacetOptionFields
  }
  occasions {
    ...FacetOptionFields
  }
  dishTypes {
    ...FacetOptionFields
  }
  mainIngredients {
    ...FacetOptionFields
  }
  diets {
    ...FacetOptionFields
  }
  difficulties {
    ...FacetOptionFields
  }
  totalTimes {
    ...FacetOptionFields
  }
  sources {
    ...FacetOptionFields
  }
  tags {
    ...FacetOptionFields
  }
  ingredients {
    ...FacetOptionFields
  }
  withImage
  cookSoon
}
    fragment FacetOptionFields on RecipeLibraryFacetOption {
  value
  label
  count
}`, {"fragmentName":"RecipeLibraryFacetsFields"}) as unknown as TypedDocumentString<RecipeLibraryFacetsFieldsFragment, unknown>;
export const RecipeContentFieldsFragmentDoc = new TypedDocumentString(`
    fragment RecipeContentFields on Recipe {
  title
  description
  image {
    id
    url
    alt
    sizes {
      hero {
        url
      }
    }
  }
  imageUrl
  servings
  yieldText
  prepTimeMinutes
  cookTimeMinutes
  totalTimeMinutes
  ingredients {
    id
    heading
    original
    quantity
    quantityMax
    unit
    name
    qualifiers
    ingredient {
      id
      label
    }
    ingredientSource
  }
  steps {
    id
    heading
    text
  }
  tags
  course
  cuisine
  occasion
  diets
  difficulty
  estimatedFields
  notes
  publisher
  creatorName
  instructionsHandoff
}
    `, {"fragmentName":"RecipeContentFields"}) as unknown as TypedDocumentString<RecipeContentFieldsFragment, unknown>;
export const RecipeTranslationStateFieldsFragmentDoc = new TypedDocumentString(`
    fragment RecipeTranslationStateFields on RecipeTranslationState {
  recipeId
  memberLanguage
  recipeLanguage
  canTranslate
  stale
  translating
  translation {
    language
    sourceLanguage
    title
    description
    notes
    ingredients {
      heading
      text
      name
      qualifiers
      keptOriginal
    }
    steps {
      heading
      text
      keptOriginal
    }
    translatedAt
  }
}
    `, {"fragmentName":"RecipeTranslationStateFields"}) as unknown as TypedDocumentString<RecipeTranslationStateFieldsFragment, unknown>;
export const WineFieldsFragmentDoc = new TypedDocumentString(`
    fragment WineFields on Wine {
  id
  producer
  name
  style
  grapes {
    name
    share
    grapeKey
    grapeName
  }
  region
  country
  appellation
  judgment
  estimates
  imageUrl
  largeImageUrl
  backImageUrl
  createdAt
  bottles {
    id
    vintage
    takenOutOn
  }
  purchases {
    id
    count
    vintage
    shopId
    pricePerBottle
    purchasedOn
  }
  notes {
    id
    text
    vintage
    notedOn
    place
    author
    mine
  }
}
    `, {"fragmentName":"WineFields"}) as unknown as TypedDocumentString<WineFieldsFragment, unknown>;
export const PendingCapturesDocument = new TypedDocumentString(`
    query PendingCaptures {
  CaptureDrafts(limit: 100, sort: "-createdAt") {
    totalDocs
    docs {
      id
      status
      title
      sourceUrl
      normalizedUrl
      kind
      errorMessage
      createdAt
      image {
        id
        url
        sizes {
          card {
            url
          }
        }
      }
      imageUrl
    }
  }
}
    `) as unknown as TypedDocumentString<PendingCapturesQuery, PendingCapturesQueryVariables>;
export const CaptureDraftDetailDocument = new TypedDocumentString(`
    query CaptureDraftDetail($id: Int!) {
  CaptureDraft(id: $id) {
    id
    status
    folders {
      ...RecipeFolderFields
    }
    recipe {
      id
      title
    }
    sourceUrl
    normalizedUrl
    linkedUrl
    creatorHandle
    videoUrl
    instagramPlayback
    linkSearch {
      state
      message
      site
      handle
      dishName
      candidates {
        id
        url
        title
      }
      fetches
      durationMs
    }
    attempt
    extractionMethod
    warnings
    errorMessage
    kind
    sourcePage
    photos {
      id
      url
      alt
      sizes {
        card {
          url
        }
        hero {
          url
        }
      }
    }
    ...CaptureDraftContentFields
  }
}
    fragment CaptureDraftContentFields on CaptureDraft {
  title
  description
  image {
    id
    url
    alt
    sizes {
      hero {
        url
      }
    }
  }
  imageUrl
  servings
  yieldText
  prepTimeMinutes
  cookTimeMinutes
  totalTimeMinutes
  ingredients {
    id
    heading
    original
    quantity
    quantityMax
    unit
    name
    qualifiers
  }
  steps {
    id
    heading
    text
  }
  tags
  course
  cuisine
  occasion
  diets
  difficulty
  estimatedFields
  notes
  publisher
  creatorName
  instructionsHandoff
}
fragment RecipeFolderFields on RecipeFolder {
  id
  name
}`) as unknown as TypedDocumentString<CaptureDraftDetailQuery, CaptureDraftDetailQueryVariables>;
export const SubmitCaptureDocument = new TypedDocumentString(`
    mutation SubmitCapture($url: String!) {
  submitCapture(url: $url) {
    draftId
    recipeId
  }
}
    `) as unknown as TypedDocumentString<SubmitCaptureMutation, SubmitCaptureMutationVariables>;
export const CaptureRecipeSourceDocument = new TypedDocumentString(`
    mutation CaptureRecipeSource($recipeId: Int!) {
  captureRecipeSource(recipeId: $recipeId) {
    draftId
    recipeId
  }
}
    `) as unknown as TypedDocumentString<CaptureRecipeSourceMutation, CaptureRecipeSourceMutationVariables>;
export const ReadRecipeVideoDocument = new TypedDocumentString(`
    mutation ReadRecipeVideo($recipeId: Int!) {
  readRecipeVideo(recipeId: $recipeId) {
    draftId
    recipeId
  }
}
    `) as unknown as TypedDocumentString<ReadRecipeVideoMutation, ReadRecipeVideoMutationVariables>;
export const FetchRecipeVideoDocument = new TypedDocumentString(`
    mutation FetchRecipeVideo($recipeId: Int!) {
  fetchRecipeVideo(recipeId: $recipeId) {
    id
  }
}
    `) as unknown as TypedDocumentString<FetchRecipeVideoMutation, FetchRecipeVideoMutationVariables>;
export const CheckInstagramPlaybackDocument = new TypedDocumentString(`
    mutation CheckInstagramPlayback($recipeId: Int!) {
  checkInstagramPlayback(recipeId: $recipeId) {
    id
    source {
      id
      instagramPlayback
    }
    alsoSeenOn {
      id
      instagramPlayback
    }
  }
}
    `) as unknown as TypedDocumentString<CheckInstagramPlaybackMutation, CheckInstagramPlaybackMutationVariables>;
export const RetryCaptureDocument = new TypedDocumentString(`
    mutation RetryCapture($draftId: Int!) {
  retryCapture(draftId: $draftId) {
    id
    status
  }
}
    `) as unknown as TypedDocumentString<RetryCaptureMutation, RetryCaptureMutationVariables>;
export const DeleteCaptureDocument = new TypedDocumentString(`
    mutation DeleteCapture($draftId: Int!) {
  deleteCapture(draftId: $draftId)
}
    `) as unknown as TypedDocumentString<DeleteCaptureMutation, DeleteCaptureMutationVariables>;
export const ConfirmCaptureDocument = new TypedDocumentString(`
    mutation ConfirmCapture($draftId: Int!, $content: RecipeContentInput!, $addToTryQueue: Boolean!, $heroPhotoId: Int, $sourcePage: String) {
  confirmCapture(
    draftId: $draftId
    content: $content
    addToTryQueue: $addToTryQueue
    heroPhotoId: $heroPhotoId
    sourcePage: $sourcePage
  ) {
    id
  }
}
    `) as unknown as TypedDocumentString<ConfirmCaptureMutation, ConfirmCaptureMutationVariables>;
export const SubmitTextCaptureDocument = new TypedDocumentString(`
    mutation SubmitTextCapture($text: String!, $url: String) {
  submitTextCapture(text: $text, url: $url) {
    draftId
    recipeId
  }
}
    `) as unknown as TypedDocumentString<SubmitTextCaptureMutation, SubmitTextCaptureMutationVariables>;
export const ProvidePastedTextDocument = new TypedDocumentString(`
    mutation ProvidePastedText($draftId: Int!, $text: String!) {
  providePastedText(draftId: $draftId, text: $text) {
    id
    status
  }
}
    `) as unknown as TypedDocumentString<ProvidePastedTextMutation, ProvidePastedTextMutationVariables>;
export const CreateRecipeDocument = new TypedDocumentString(`
    mutation CreateRecipe($content: RecipeContentInput!, $addToTryQueue: Boolean!) {
  createRecipe(content: $content, addToTryQueue: $addToTryQueue) {
    id
  }
}
    `) as unknown as TypedDocumentString<CreateRecipeMutation, CreateRecipeMutationVariables>;
export const SubmitPageCaptureDocument = new TypedDocumentString(`
    mutation SubmitPageCapture($url: String!, $html: String!, $image: String, $imageUrl: String) {
  submitPageCapture(url: $url, html: $html, image: $image, imageUrl: $imageUrl) {
    draftId
    recipeId
  }
}
    `) as unknown as TypedDocumentString<SubmitPageCaptureMutation, SubmitPageCaptureMutationVariables>;
export const PickCaptureCandidateDocument = new TypedDocumentString(`
    mutation PickCaptureCandidate($draftId: Int!, $url: String!) {
  pickCaptureCandidate(draftId: $draftId, url: $url) {
    id
    status
  }
}
    `) as unknown as TypedDocumentString<PickCaptureCandidateMutation, PickCaptureCandidateMutationVariables>;
export const SearchCreatorWebsiteDocument = new TypedDocumentString(`
    mutation SearchCreatorWebsite($draftId: Int!, $website: String!) {
  searchCreatorWebsite(draftId: $draftId, website: $website) {
    id
    status
  }
}
    `) as unknown as TypedDocumentString<SearchCreatorWebsiteMutation, SearchCreatorWebsiteMutationVariables>;
export const SetCookSoonVoteDocument = new TypedDocumentString(`
    mutation SetCookSoonVote($recipeId: Int!, $wanted: Boolean!) {
  setCookSoonVote(recipeId: $recipeId, wanted: $wanted) {
    id
    cookSoonVoters
    cookSoonVotedByMe
  }
}
    `) as unknown as TypedDocumentString<SetCookSoonVoteMutation, SetCookSoonVoteMutationVariables>;
export const MealPlanDocument = new TypedDocumentString(`
    query MealPlan($from: DateTime!, $to: DateTime!) {
  PlannedRecipes(
    where: {plannedOn: {greater_than_equal: $from, less_than_equal: $to}}
    limit: 300
    sort: "plannedOn"
  ) {
    docs {
      ...PlannedRecipeFields
    }
  }
}
    fragment PlannedRecipeFields on PlannedRecipe {
  id
  plannedOn
  cooking {
    id
  }
  recipe {
    id
    title
    translatedTitle
    judgment
    course
    totalTimeMinutes
    image {
      id
      url
      alt
      sizes {
        card {
          url
        }
      }
    }
    imageUrl
  }
}`) as unknown as TypedDocumentString<MealPlanQuery, MealPlanQueryVariables>;
export const PlanRecipeDocument = new TypedDocumentString(`
    mutation PlanRecipe($recipeId: Int!, $date: String!) {
  planRecipe(recipeId: $recipeId, date: $date) {
    id
    plannedOn
  }
}
    `) as unknown as TypedDocumentString<PlanRecipeMutation, PlanRecipeMutationVariables>;
export const MovePlannedRecipeDocument = new TypedDocumentString(`
    mutation MovePlannedRecipe($plannedRecipeId: Int!, $date: String!) {
  movePlannedRecipe(plannedRecipeId: $plannedRecipeId, date: $date) {
    id
    plannedOn
  }
}
    `) as unknown as TypedDocumentString<MovePlannedRecipeMutation, MovePlannedRecipeMutationVariables>;
export const RemovePlannedRecipeDocument = new TypedDocumentString(`
    mutation RemovePlannedRecipe($plannedRecipeId: Int!) {
  removePlannedRecipe(plannedRecipeId: $plannedRecipeId)
}
    `) as unknown as TypedDocumentString<RemovePlannedRecipeMutation, RemovePlannedRecipeMutationVariables>;
export const ConfirmPlannedCookingDocument = new TypedDocumentString(`
    mutation ConfirmPlannedCooking($plannedRecipeId: Int!, $timeZone: String!) {
  confirmPlannedCooking(plannedRecipeId: $plannedRecipeId, timeZone: $timeZone) {
    id
    cookedOn
    undoToken
  }
}
    `) as unknown as TypedDocumentString<ConfirmPlannedCookingMutation, ConfirmPlannedCookingMutationVariables>;
export const QuickPicksDocument = new TypedDocumentString(`
    query QuickPicks($limit: Int, $exclude: [Int!]) {
  quickPicks(limit: $limit, exclude: $exclude) {
    ...RecipeCardFields
    source {
      id
      url
      videoUrl
      instagramPlayback
    }
    alsoSeenOn {
      id
      url
      normalizedUrl
      videoUrl
      instagramPlayback
    }
  }
}
    fragment RecipeCardFields on Recipe {
  id
  title
  translatedTitle
  linkOnly
  judgment
  inTryQueue
  createdAt
  unseen
  lastCookedOn
  cookingCount
  cookSoonVoters
  cookSoonVotedByMe
  plannedOn
  includeTermsUsed
  image {
    id
    url
    alt
    sizes {
      card {
        url
        width
        height
      }
    }
  }
  imageUrl
  servings
  totalTimeMinutes
  course
  occasion
  diets
  estimatedFields
  publisher
  source {
    id
    kind
    page
    normalizedUrl
  }
}`) as unknown as TypedDocumentString<QuickPicksQuery, QuickPicksQueryVariables>;
export const AddHouseholdMemberDocument = new TypedDocumentString(`
    mutation AddHouseholdMember($displayName: String!) {
  addHouseholdMember(displayName: $displayName) {
    membershipId
    displayName
    accessPath
  }
}
    `) as unknown as TypedDocumentString<AddHouseholdMemberMutation, AddHouseholdMemberMutationVariables>;
export const RegenerateMemberAccessLinkDocument = new TypedDocumentString(`
    mutation RegenerateMemberAccessLink($membershipId: Int!) {
  regenerateMemberAccessLink(membershipId: $membershipId) {
    membershipId
    displayName
    accessPath
  }
}
    `) as unknown as TypedDocumentString<RegenerateMemberAccessLinkMutation, RegenerateMemberAccessLinkMutationVariables>;
export const RemoveHouseholdMemberDocument = new TypedDocumentString(`
    mutation RemoveHouseholdMember($membershipId: Int!) {
  removeHouseholdMember(membershipId: $membershipId)
}
    `) as unknown as TypedDocumentString<RemoveHouseholdMemberMutation, RemoveHouseholdMemberMutationVariables>;
export const IngredientSearchDocument = new TypedDocumentString(`
    query IngredientSearch($query: String!, $limit: Int) {
  ingredientSearch(query: $query, limit: $limit) {
    id
    label
    labelDe
    labelEn
    category
  }
}
    `) as unknown as TypedDocumentString<IngredientSearchQuery, IngredientSearchQueryVariables>;
export const HouseholdIngredientsDocument = new TypedDocumentString(`
    query HouseholdIngredients {
  householdIngredients {
    recipeCount
    ingredient {
      id
      label
      labelDe
      labelEn
      category
    }
  }
}
    `) as unknown as TypedDocumentString<HouseholdIngredientsQuery, HouseholdIngredientsQueryVariables>;
export const SuggestRecipeIngredientsDocument = new TypedDocumentString(`
    mutation SuggestRecipeIngredients($recipeId: Int!) {
  suggestRecipeIngredients(recipeId: $recipeId) {
    mapped
    suggestions {
      original
      ingredient {
        id
        label
        labelDe
      }
    }
  }
}
    `) as unknown as TypedDocumentString<SuggestRecipeIngredientsMutation, SuggestRecipeIngredientsMutationVariables>;
export const RecipeFoldersDocument = new TypedDocumentString(`
    query RecipeFolders {
  recipeFolders {
    id
    name
    recipeCount
  }
}
    `) as unknown as TypedDocumentString<RecipeFoldersQuery, RecipeFoldersQueryVariables>;
export const CreateRecipeFolderDocument = new TypedDocumentString(`
    mutation CreateRecipeFolder($name: String!) {
  createRecipeFolder(name: $name) {
    ...RecipeFolderFields
  }
}
    fragment RecipeFolderFields on RecipeFolder {
  id
  name
}`) as unknown as TypedDocumentString<CreateRecipeFolderMutation, CreateRecipeFolderMutationVariables>;
export const RenameRecipeFolderDocument = new TypedDocumentString(`
    mutation RenameRecipeFolder($folderId: Int!, $name: String!) {
  renameRecipeFolder(folderId: $folderId, name: $name) {
    ...RecipeFolderFields
  }
}
    fragment RecipeFolderFields on RecipeFolder {
  id
  name
}`) as unknown as TypedDocumentString<RenameRecipeFolderMutation, RenameRecipeFolderMutationVariables>;
export const DeleteRecipeFolderDocument = new TypedDocumentString(`
    mutation DeleteRecipeFolder($folderId: Int!) {
  deleteRecipeFolder(folderId: $folderId)
}
    `) as unknown as TypedDocumentString<DeleteRecipeFolderMutation, DeleteRecipeFolderMutationVariables>;
export const SetRecipeFoldersDocument = new TypedDocumentString(`
    mutation SetRecipeFolders($recipeId: Int!, $folderIds: [Int!]!) {
  setRecipeFolders(recipeId: $recipeId, folderIds: $folderIds) {
    id
    folders {
      ...RecipeFolderFields
    }
  }
}
    fragment RecipeFolderFields on RecipeFolder {
  id
  name
}`) as unknown as TypedDocumentString<SetRecipeFoldersMutation, SetRecipeFoldersMutationVariables>;
export const SetCaptureDraftFoldersDocument = new TypedDocumentString(`
    mutation SetCaptureDraftFolders($draftId: Int!, $folderIds: [Int!]!) {
  setCaptureDraftFolders(draftId: $draftId, folderIds: $folderIds) {
    id
    folders {
      ...RecipeFolderFields
    }
  }
}
    fragment RecipeFolderFields on RecipeFolder {
  id
  name
}`) as unknown as TypedDocumentString<SetCaptureDraftFoldersMutation, SetCaptureDraftFoldersMutationVariables>;
export const MeDocument = new TypedDocumentString(`
    query Me {
  meProductAccess {
    user {
      membership {
        id
        displayName
        language
        household {
          id
        }
      }
    }
  }
  HouseholdMemberships(limit: 100, sort: "createdAt") {
    docs {
      id
      displayName
      createdAt
      endedAt
    }
  }
}
    `) as unknown as TypedDocumentString<MeQuery, MeQueryVariables>;
export const RecipeLibrarySearchDocument = new TypedDocumentString(`
    query RecipeLibrarySearch($query: RecipeLibraryQueryInput!, $visitId: String, $limit: Int) {
  recipeLibrarySearch(query: $query, visitId: $visitId, limit: $limit) {
    totalCount
    recipes {
      ...RecipeCardFields
    }
    facets {
      ...RecipeLibraryFacetsFields
    }
  }
}
    fragment RecipeCardFields on Recipe {
  id
  title
  translatedTitle
  linkOnly
  judgment
  inTryQueue
  createdAt
  unseen
  lastCookedOn
  cookingCount
  cookSoonVoters
  cookSoonVotedByMe
  plannedOn
  includeTermsUsed
  image {
    id
    url
    alt
    sizes {
      card {
        url
        width
        height
      }
    }
  }
  imageUrl
  servings
  totalTimeMinutes
  course
  occasion
  diets
  estimatedFields
  publisher
  source {
    id
    kind
    page
    normalizedUrl
  }
}
fragment FacetOptionFields on RecipeLibraryFacetOption {
  value
  label
  count
}
fragment RecipeLibraryFacetsFields on RecipeLibraryFacets {
  views {
    ...FacetOptionFields
  }
  courses {
    ...FacetOptionFields
  }
  cuisines {
    ...FacetOptionFields
  }
  occasions {
    ...FacetOptionFields
  }
  dishTypes {
    ...FacetOptionFields
  }
  mainIngredients {
    ...FacetOptionFields
  }
  diets {
    ...FacetOptionFields
  }
  difficulties {
    ...FacetOptionFields
  }
  totalTimes {
    ...FacetOptionFields
  }
  sources {
    ...FacetOptionFields
  }
  tags {
    ...FacetOptionFields
  }
  ingredients {
    ...FacetOptionFields
  }
  withImage
  cookSoon
}`) as unknown as TypedDocumentString<RecipeLibrarySearchQuery, RecipeLibrarySearchQueryVariables>;
export const StartTryQueueVisitDocument = new TypedDocumentString(`
    mutation StartTryQueueVisit($visitId: String!) {
  startTryQueueVisit(visitId: $visitId)
}
    `) as unknown as TypedDocumentString<StartTryQueueVisitMutation, StartTryQueueVisitMutationVariables>;
export const ConfirmCookingDocument = new TypedDocumentString(`
    mutation ConfirmCooking($recipeId: Int!, $timeZone: String!) {
  confirmCooking(recipeId: $recipeId, timeZone: $timeZone) {
    id
    cookedOn
    undoToken
  }
}
    `) as unknown as TypedDocumentString<ConfirmCookingMutation, ConfirmCookingMutationVariables>;
export const UndoCookingDocument = new TypedDocumentString(`
    mutation UndoCooking($recipeId: Int!, $undoToken: String!) {
  undoCooking(recipeId: $recipeId, undoToken: $undoToken) {
    id
    inTryQueue
  }
}
    `) as unknown as TypedDocumentString<UndoCookingMutation, UndoCookingMutationVariables>;
export const SetRecipeJudgmentDocument = new TypedDocumentString(`
    mutation SetRecipeJudgment($recipeId: Int!, $judgment: RecipeJudgmentInput!) {
  setRecipeJudgment(recipeId: $recipeId, judgment: $judgment) {
    id
    judgment
    inTryQueue
  }
}
    `) as unknown as TypedDocumentString<SetRecipeJudgmentMutation, SetRecipeJudgmentMutationVariables>;
export const RecipeDetailDocument = new TypedDocumentString(`
    query RecipeDetail($id: Int!) {
  recipe(id: $id) {
    id
    linkOnly
    judgment
    inTryQueue
    createdAt
    lastCookedOn
    cookingCount
    cookSoonVoters
    cookSoonVotedByMe
    plannedOn
    folders {
      ...RecipeFolderFields
    }
    ...RecipeContentFields
    source {
      id
      kind
      page
      url
      normalizedUrl
      creatorHandle
      videoUrl
      videoDurationSeconds
      videoBytes
      videoReadAt
      instagramPlayback
    }
    alsoSeenOn {
      id
      kind
      url
      normalizedUrl
      creatorHandle
      videoUrl
      videoDurationSeconds
      videoBytes
      videoReadAt
      instagramPlayback
    }
  }
}
    fragment RecipeFolderFields on RecipeFolder {
  id
  name
}
fragment RecipeContentFields on Recipe {
  title
  description
  image {
    id
    url
    alt
    sizes {
      hero {
        url
      }
    }
  }
  imageUrl
  servings
  yieldText
  prepTimeMinutes
  cookTimeMinutes
  totalTimeMinutes
  ingredients {
    id
    heading
    original
    quantity
    quantityMax
    unit
    name
    qualifiers
    ingredient {
      id
      label
    }
    ingredientSource
  }
  steps {
    id
    heading
    text
  }
  tags
  course
  cuisine
  occasion
  diets
  difficulty
  estimatedFields
  notes
  publisher
  creatorName
  instructionsHandoff
}`) as unknown as TypedDocumentString<RecipeDetailQuery, RecipeDetailQueryVariables>;
export const UpdateRecipeDocument = new TypedDocumentString(`
    mutation UpdateRecipe($recipeId: Int!, $content: RecipeContentInput!) {
  updateRecipe(recipeId: $recipeId, content: $content) {
    id
  }
}
    `) as unknown as TypedDocumentString<UpdateRecipeMutation, UpdateRecipeMutationVariables>;
export const RecipeTranslationDocument = new TypedDocumentString(`
    query RecipeTranslation($recipeId: Int!) {
  recipeTranslation(recipeId: $recipeId) {
    ...RecipeTranslationStateFields
  }
}
    fragment RecipeTranslationStateFields on RecipeTranslationState {
  recipeId
  memberLanguage
  recipeLanguage
  canTranslate
  stale
  translating
  translation {
    language
    sourceLanguage
    title
    description
    notes
    ingredients {
      heading
      text
      name
      qualifiers
      keptOriginal
    }
    steps {
      heading
      text
      keptOriginal
    }
    translatedAt
  }
}`) as unknown as TypedDocumentString<RecipeTranslationQuery, RecipeTranslationQueryVariables>;
export const TranslateRecipeDocument = new TypedDocumentString(`
    mutation TranslateRecipe($recipeId: Int!) {
  translateRecipe(recipeId: $recipeId) {
    status
    state {
      ...RecipeTranslationStateFields
    }
  }
}
    fragment RecipeTranslationStateFields on RecipeTranslationState {
  recipeId
  memberLanguage
  recipeLanguage
  canTranslate
  stale
  translating
  translation {
    language
    sourceLanguage
    title
    description
    notes
    ingredients {
      heading
      text
      name
      qualifiers
      keptOriginal
    }
    steps {
      heading
      text
      keptOriginal
    }
    translatedAt
  }
}`) as unknown as TypedDocumentString<TranslateRecipeMutation, TranslateRecipeMutationVariables>;
export const SetMyLanguageDocument = new TypedDocumentString(`
    mutation SetMyLanguage($language: AppLanguage!) {
  setMyLanguage(language: $language)
}
    `) as unknown as TypedDocumentString<SetMyLanguageMutation, SetMyLanguageMutationVariables>;
export const MyShareTokenDocument = new TypedDocumentString(`
    query MyShareToken {
  myShareToken {
    createdAt
    lastUsedAt
  }
}
    `) as unknown as TypedDocumentString<MyShareTokenQuery, MyShareTokenQueryVariables>;
export const CreateShareTokenDocument = new TypedDocumentString(`
    mutation CreateShareToken {
  createShareToken {
    token
    createdAt
    lastUsedAt
  }
}
    `) as unknown as TypedDocumentString<CreateShareTokenMutation, CreateShareTokenMutationVariables>;
export const RemoveShareTokenDocument = new TypedDocumentString(`
    mutation RemoveShareToken {
  removeShareToken
}
    `) as unknown as TypedDocumentString<RemoveShareTokenMutation, RemoveShareTokenMutationVariables>;
export const VoiceFilterDocument = new TypedDocumentString(`
    mutation VoiceFilter($audio: String!, $mimeType: String!, $filters: String!) {
  voiceFilter(audio: $audio, mimeType: $mimeType, filters: $filters) {
    status
    heard
    filters
  }
}
    `) as unknown as TypedDocumentString<VoiceFilterMutation, VoiceFilterMutationVariables>;
export const WineCollectionDocument = new TypedDocumentString(`
    query WineCollection {
  wineCollection {
    wines {
      ...WineFields
    }
    shops {
      id
      name
      url
    }
  }
}
    fragment WineFields on Wine {
  id
  producer
  name
  style
  grapes {
    name
    share
    grapeKey
    grapeName
  }
  region
  country
  appellation
  judgment
  estimates
  imageUrl
  largeImageUrl
  backImageUrl
  createdAt
  bottles {
    id
    vintage
    takenOutOn
  }
  purchases {
    id
    count
    vintage
    shopId
    pricePerBottle
    purchasedOn
  }
  notes {
    id
    text
    vintage
    notedOn
    place
    author
    mine
  }
}`) as unknown as TypedDocumentString<WineCollectionQuery, WineCollectionQueryVariables>;
export const UpdateWineDocument = new TypedDocumentString(`
    mutation UpdateWine($wineId: Int!, $wine: WineInput!) {
  updateWine(wineId: $wineId, wine: $wine)
}
    `) as unknown as TypedDocumentString<UpdateWineMutation, UpdateWineMutationVariables>;
export const SetWineJudgmentDocument = new TypedDocumentString(`
    mutation SetWineJudgment($wineId: Int!, $judgment: WineJudgment!) {
  setWineJudgment(wineId: $wineId, judgment: $judgment)
}
    `) as unknown as TypedDocumentString<SetWineJudgmentMutation, SetWineJudgmentMutationVariables>;
export const MergeWinesDocument = new TypedDocumentString(`
    mutation MergeWines($fromId: Int!, $intoId: Int!) {
  mergeWines(fromId: $fromId, intoId: $intoId)
}
    `) as unknown as TypedDocumentString<MergeWinesMutation, MergeWinesMutationVariables>;
export const DeleteWineDocument = new TypedDocumentString(`
    mutation DeleteWine($wineId: Int!) {
  deleteWine(wineId: $wineId)
}
    `) as unknown as TypedDocumentString<DeleteWineMutation, DeleteWineMutationVariables>;
export const AddWinePurchaseDocument = new TypedDocumentString(`
    mutation AddWinePurchase($wineId: Int!, $purchase: WinePurchaseInput!) {
  addWinePurchase(wineId: $wineId, purchase: $purchase)
}
    `) as unknown as TypedDocumentString<AddWinePurchaseMutation, AddWinePurchaseMutationVariables>;
export const UpdateWinePurchaseDocument = new TypedDocumentString(`
    mutation UpdateWinePurchase($purchaseId: Int!, $purchase: WinePurchaseInput!) {
  updateWinePurchase(purchaseId: $purchaseId, purchase: $purchase)
}
    `) as unknown as TypedDocumentString<UpdateWinePurchaseMutation, UpdateWinePurchaseMutationVariables>;
export const DeleteWinePurchaseDocument = new TypedDocumentString(`
    mutation DeleteWinePurchase($purchaseId: Int!) {
  deleteWinePurchase(purchaseId: $purchaseId)
}
    `) as unknown as TypedDocumentString<DeleteWinePurchaseMutation, DeleteWinePurchaseMutationVariables>;
export const TakeOutBottleDocument = new TypedDocumentString(`
    mutation TakeOutBottle($wineId: Int!, $vintage: Int, $takenOutOn: String) {
  takeOutBottle(wineId: $wineId, vintage: $vintage, takenOutOn: $takenOutOn)
}
    `) as unknown as TypedDocumentString<TakeOutBottleMutation, TakeOutBottleMutationVariables>;
export const PutBottleBackDocument = new TypedDocumentString(`
    mutation PutBottleBack($bottleId: Int!) {
  putBottleBack(bottleId: $bottleId)
}
    `) as unknown as TypedDocumentString<PutBottleBackMutation, PutBottleBackMutationVariables>;
export const AddWineNoteDocument = new TypedDocumentString(`
    mutation AddWineNote($wineId: Int!, $note: WineNoteInput!) {
  addWineNote(wineId: $wineId, note: $note)
}
    `) as unknown as TypedDocumentString<AddWineNoteMutation, AddWineNoteMutationVariables>;
export const DeleteWineNoteDocument = new TypedDocumentString(`
    mutation DeleteWineNote($noteId: Int!) {
  deleteWineNote(noteId: $noteId)
}
    `) as unknown as TypedDocumentString<DeleteWineNoteMutation, DeleteWineNoteMutationVariables>;
export const UpdateWineShopDocument = new TypedDocumentString(`
    mutation UpdateWineShop($shopId: Int!, $url: String) {
  updateWineShop(shopId: $shopId, url: $url)
}
    `) as unknown as TypedDocumentString<UpdateWineShopMutation, UpdateWineShopMutationVariables>;