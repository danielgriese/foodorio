import { lexicalEditor } from "@payloadcms/richtext-lexical";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildConfig, type PayloadRequest } from "payload";
import sharp from "sharp";

import { Media } from "./collections/Media";
import { Cookings } from "./collections/Cookings";
import { HouseholdMemberships } from "./collections/HouseholdMemberships";
import { Households } from "./collections/Households";
import { ProductAccesses } from "./collections/ProductAccesses";
import { Recipes } from "./collections/Recipes";
import { Sources } from "./collections/Sources";
import { Users } from "./collections/Users";
import { databaseAdapter } from "./payload/database";
import { confirmCooking, undoCooking } from "./recipes/cookings";
import {
  getRecipe,
  listRecipeLibrary,
  saveSourceUrl,
  setRecipeJudgment,
  type RecipeJudgment,
  type RecipeLibraryView,
} from "./recipes/recipe-library";
import { startTryQueueVisit } from "./recipes/try-queue-visits";
import { sourceProcessing } from "./sources/source-processing";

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
    Sources,
    Recipes,
    Cookings,
  ],
  db: databaseAdapter,
  editor: lexicalEditor(),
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
        saveSourceUrl: {
          type: new GraphQL.GraphQLNonNull(collections.recipes.graphQL!.type),
          args: {
            url: { type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLString) },
          },
          resolve: (
            _source: unknown,
            { url }: { url: string },
            { req }: { req: PayloadRequest },
          ) => saveSourceUrl(req, url),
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
  jobs: {
    autoRun:
      process.env.NODE_ENV === "test"
        ? undefined
        : [
            {
              cron: "* * * * * *",
              disableScheduling: true,
              queue: "source-processing",
            },
          ],
    tasks: [
      {
        slug: "process-source-title",
        inputSchema: [
          {
            name: "recipeId",
            type: "number",
            required: true,
          },
        ],
        outputSchema: [],
        handler: async ({ input, req }) => {
          const recipe = await req.payload.findByID({
            collection: "recipes",
            id: input.recipeId,
            depth: 1,
            showHiddenFields: true,
          });
          const productAccesses = await req.payload.find({
            collection: "product-accesses",
            where: {
              membership: {
                equals:
                  typeof recipe.addedBy === "object"
                    ? recipe.addedBy.id
                    : recipe.addedBy,
              },
            },
            limit: 1,
            depth: 0,
          });
          const productAccess = productAccesses.docs[0];

          if (!productAccess) {
            throw new Error("Recipe has no active Source processing access.");
          }

          req.user = productAccess;
          await sourceProcessing.process(req, recipe.id);

          return { output: {} };
        },
        onFail: async ({ input, req }) => {
          const recipeId =
            input && "recipeId" in input ? Number(input.recipeId) : undefined;

          if (recipeId) {
            await req.payload
              .update({
                collection: "recipes",
                id: recipeId,
                data: { titleLookupStatus: "failed" },
              })
              .catch(() => undefined);
          }
        },
      },
    ],
  },
  secret: process.env.PAYLOAD_SECRET || "",
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
});
