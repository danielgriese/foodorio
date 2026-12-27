import { lexicalEditor } from "@payloadcms/richtext-lexical";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildConfig, type PayloadRequest } from "payload";
import sharp from "sharp";

import { CaptureDrafts } from "./collections/CaptureDrafts";
import { CreatorWebsites } from "./collections/CreatorWebsites";
import { Media } from "./collections/Media";
import { CookSoonVotes } from "./collections/CookSoonVotes";
import { Cookings } from "./collections/Cookings";
import { Grapes } from "./collections/Grapes";
import { HouseholdMemberships } from "./collections/HouseholdMemberships";
import { Households } from "./collections/Households";
import { Ingredients } from "./collections/Ingredients";
import { PlannedRecipes } from "./collections/PlannedRecipes";
import { ProductAccesses } from "./collections/ProductAccesses";
import { mediaStoragePlugin } from "./media/media-storage";
import { RecipeFolders } from "./collections/RecipeFolders";
import { Recipes } from "./collections/Recipes";
import { RecipeTranslations } from "./collections/RecipeTranslations";
import { ShareTokens } from "./collections/ShareTokens";
import { SourceSnapshots } from "./collections/SourceSnapshots";
import { Sources } from "./collections/Sources";
import { Users } from "./collections/Users";
import { WineBottles, WineNotes, WinePurchases, Wines, WineShops } from "./collections/Wines";
import { captureMutations } from "./graphql/capture-mutations";
import { householdMemberMutations } from "./graphql/household-member-mutations";
import { shareTokenMutations, shareTokenQueries } from "./graphql/share-token-graphql";
import { ingredientMutations, ingredientQueries } from "./graphql/ingredient-queries";
import { databaseAdapter } from "./payload/database";
import { confirmCooking, undoCooking } from "./recipes/cookings";
import {
  getRecipe,
  listRecipeLibrary,
  setRecipeJudgment,
  voteCookSoon,
  type RecipeJudgment,
  type RecipeLibraryView,
} from "./recipes/recipe-library";
import { mealPlanMutations } from "./graphql/meal-plan-mutations";
import { recipeFolderMutations, recipeFolderQueries } from "./graphql/recipe-folder-graphql";
import {
  recipeTranslationMutations,
  recipeTranslationQueries,
} from "./graphql/recipe-translation-graphql";
import { recipeLibrarySearchQuery } from "./graphql/recipe-library-search-query";
import { voiceFilterMutations } from "./graphql/voice-filter-mutation";
import { wineMutations, wineQueries } from "./graphql/wine-graphql";
import { quickPicks } from "./recipes/quick-picks";
import { startTryQueueVisit } from "./recipes/try-queue-visits";

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: dirname,
    },
  },
  collections: [
    Users,
    Media,
    Households,
    HouseholdMemberships,
    ProductAccesses,
    ShareTokens,
    Sources,
    SourceSnapshots,
    RecipeFolders,
    Recipes,
    RecipeTranslations,
    CaptureDrafts,
    CreatorWebsites,
    Cookings,
    CookSoonVotes,
    PlannedRecipes,
    Ingredients,
    Grapes,
    Wines,
    WineShops,
    WinePurchases,
    WineBottles,
    WineNotes,
  ],
  db: databaseAdapter,
  editor: lexicalEditor(),
  // Durable Media in Vercel Blob; local disk without Blob env (see media-storage.ts).
  plugins: [mediaStoragePlugin()],
  graphQL: {
    queries: (GraphQL, { collections }) => {
      const recipeType = collections.recipes.graphQL!.type;
      const recipeLibraryView = new GraphQL.GraphQLEnumType({
        name: "RecipeLibraryView",
        values: {
          ALL: { value: "all" },
          COOKED_RECENTLY: { value: "cookedRecently" },
          DISCARDED: { value: "discarded" },
          FAVORITES: { value: "favorites" },
          TRY: { value: "try" },
        },
      });

      return {
        recipeLibrarySearch: recipeLibrarySearchQuery(GraphQL, {
          recipe: recipeType,
          view: recipeLibraryView,
        }),
        ...ingredientQueries(GraphQL),
        ...shareTokenQueries(GraphQL),
        ...recipeFolderQueries(GraphQL),
        ...recipeTranslationQueries(GraphQL),
        ...wineQueries(GraphQL),
        quickPicks: {
          type: new GraphQL.GraphQLNonNull(
            new GraphQL.GraphQLList(new GraphQL.GraphQLNonNull(recipeType)),
          ),
          args: {
            limit: { type: GraphQL.GraphQLInt },
            exclude: {
              type: new GraphQL.GraphQLList(
                new GraphQL.GraphQLNonNull(GraphQL.GraphQLInt),
              ),
            },
          },
          resolve: (
            _source: unknown,
            { limit, exclude }: { limit?: number; exclude?: number[] },
            { req }: { req: PayloadRequest },
          ) => quickPicks(req, { limit, exclude }),
        },
        recipeLibrary: {
          type: new GraphQL.GraphQLNonNull(
            new GraphQL.GraphQLList(new GraphQL.GraphQLNonNull(recipeType)),
          ),
          args: {
            visitId: {
              type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLString),
            },
            view: {
              type: new GraphQL.GraphQLNonNull(recipeLibraryView),
            },
          },
          resolve: (
            _source: unknown,
            { view, visitId }: { view: RecipeLibraryView; visitId: string },
            { req }: { req: PayloadRequest },
          ) => listRecipeLibrary(req, view, visitId),
        },
        recipe: {
          type: new GraphQL.GraphQLNonNull(recipeType),
          args: {
            id: { type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLInt) },
          },
          resolve: (
            _source: unknown,
            { id }: { id: number },
            { req }: { req: PayloadRequest },
          ) => getRecipe(req, id),
        },
      };
    },
    mutations: (GraphQL, { collections }) => {
      const cookingConfirmation = new GraphQL.GraphQLObjectType({
        name: "CookingConfirmation",
        fields: {
          cookedOn: {
            type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLString),
          },
          id: { type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLInt) },
          undoToken: {
            type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLString),
          },
        },
      });

      return {
        ...captureMutations(GraphQL, {
          recipe: collections.recipes.graphQL!.type,
          captureDraft: collections["capture-drafts"].graphQL!.type,
        }),
        ...householdMemberMutations(GraphQL),
        ...recipeFolderMutations(GraphQL, {
          recipe: collections.recipes.graphQL!.type,
          captureDraft: collections["capture-drafts"].graphQL!.type,
          recipeFolder: collections["recipe-folders"].graphQL!.type,
        }),
        ...shareTokenMutations(GraphQL),
        ...voiceFilterMutations(GraphQL),
        ...recipeTranslationMutations(GraphQL),
        ...ingredientMutations(GraphQL),
        ...wineMutations(GraphQL),
        ...mealPlanMutations(GraphQL, {
          plannedRecipe: collections["planned-recipes"].graphQL!.type,
          cookingConfirmation,
        }),
        confirmCooking: {
          type: new GraphQL.GraphQLNonNull(cookingConfirmation),
          args: {
            recipeId: {
              type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLInt),
            },
            timeZone: {
              type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLString),
            },
          },
          resolve: (
            _source: unknown,
            { recipeId, timeZone }: { recipeId: number; timeZone: string },
            { req }: { req: PayloadRequest },
          ) => confirmCooking(req, recipeId, timeZone),
        },
        startTryQueueVisit: {
          type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLBoolean),
          args: {
            visitId: {
              type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLString),
            },
          },
          resolve: (
            _source: unknown,
            { visitId }: { visitId: string },
            { req }: { req: PayloadRequest },
          ) => startTryQueueVisit(req, visitId),
        },
        setRecipeJudgment: {
          type: new GraphQL.GraphQLNonNull(collections.recipes.graphQL!.type),
          args: {
            judgment: {
              type: new GraphQL.GraphQLNonNull(
                new GraphQL.GraphQLEnumType({
                  name: "RecipeJudgmentInput",
                  values: {
                    DISCARDED: { value: "discarded" },
                    FAVORITE: { value: "favorite" },
                    NEUTRAL: { value: "neutral" },
                  },
                }),
              ),
            },
            recipeId: {
              type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLInt),
            },
          },
          resolve: (
            _source: unknown,
            {
              judgment,
              recipeId,
            }: { judgment: RecipeJudgment; recipeId: number },
            { req }: { req: PayloadRequest },
          ) => setRecipeJudgment(req, recipeId, judgment),
        },
        setCookSoonVote: {
          type: new GraphQL.GraphQLNonNull(collections.recipes.graphQL!.type),
          args: {
            recipeId: { type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLInt) },
            wanted: {
              type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLBoolean),
            },
          },
          resolve: (
            _source: unknown,
            { recipeId, wanted }: { recipeId: number; wanted: boolean },
            { req }: { req: PayloadRequest },
          ) => voteCookSoon(req, recipeId, wanted),
        },
        undoCooking: {
          type: new GraphQL.GraphQLNonNull(collections.recipes.graphQL!.type),
          args: {
            recipeId: { type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLInt) },
            undoToken: {
              type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLString),
            },
          },
          resolve: (
            _source: unknown,
            {
              recipeId,
              undoToken,
            }: { recipeId: number; undoToken: string },
            { req }: { req: PayloadRequest },
          ) => undoCooking(req, recipeId, undoToken),
        },
      };
    },
  },
  secret: process.env.PAYLOAD_SECRET || "",
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
});
