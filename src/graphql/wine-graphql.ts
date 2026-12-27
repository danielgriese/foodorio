import type * as GraphQLModule from "graphql";
import type { PayloadRequest } from "payload";

import { withMemberErrors } from "./member-errors";
import {
  addWineNote,
  addWinePurchase,
  deleteWine,
  deleteWineNote,
  deleteWinePurchase,
  listWineCollection,
  mergeWines,
  putBottleBack,
  setWineJudgment,
  takeOutBottle,
  updateWine,
  updateWinePurchase,
  updateWineShop,
  type WineInput,
  type WineNoteInput,
  type WinePurchaseInput,
} from "../wines/wine-collection";
import {
  WINE_ESTIMATE_FIELDS,
  WINE_JUDGMENTS,
  WINE_STYLES,
  type WineJudgment,
} from "../wines/wine-model";

/**
 * The Wine collection of the caller's Household. A Wine Capture is not here:
 * it carries photos, so it goes through the route handlers under
 * src/app/(frontend)/wine/capture.
 */

type Context = { req: PayloadRequest };

const enums = new WeakMap<typeof GraphQLModule, ReturnType<typeof buildEnums>>();

function buildEnums(GraphQL: typeof GraphQLModule) {
  const make = (name: string, values: readonly string[]) =>
    new GraphQL.GraphQLEnumType({
      name,
      values: Object.fromEntries(values.map((value) => [value, { value }])),
    });
  return {
    style: make("WineStyle", WINE_STYLES),
    judgment: make("WineJudgment", WINE_JUDGMENTS),
    estimate: make("WineEstimateField", WINE_ESTIMATE_FIELDS),
  };
}

/** Queries and mutations share one instance of each enum type. */
function enumsOf(GraphQL: typeof GraphQLModule) {
  const known = enums.get(GraphQL) ?? buildEnums(GraphQL);
  enums.set(GraphQL, known);
  return known;
}

export function wineQueries(GraphQL: typeof GraphQLModule) {
  const { GraphQLBoolean, GraphQLFloat, GraphQLInt, GraphQLList, GraphQLNonNull, GraphQLString } =
    GraphQL;
  const { style, judgment, estimate } = enumsOf(GraphQL);
  const need = <T extends GraphQLModule.GraphQLType>(type: T) => ({ type: new GraphQLNonNull(type) });
  const listOf = (type: GraphQLModule.GraphQLOutputType) =>
    need(new GraphQLList(new GraphQLNonNull(type)));
  const object = (name: string, fields: GraphQLModule.GraphQLFieldConfigMap<unknown, unknown>) =>
    new GraphQL.GraphQLObjectType({ name, fields });
  const id = need(GraphQLInt);
  const string = { type: GraphQLString };
  const vintage = { type: GraphQLInt };

  const wine = object("Wine", {
    id,
    producer: need(GraphQLString),
    name: string,
    style: { type: style },
    grapes: listOf(
      object("WineGrape", {
        name: { ...need(GraphQLString), description: "The grape as written." },
        share: { type: GraphQLFloat, description: "Percent of the blend." },
        grapeKey: { ...string, description: "Key of the Grape; null while unmapped." },
        grapeName: string,
      }),
    ),
    region: string,
    country: { ...string, description: "ISO 3166 code." },
    appellation: string,
    judgment: need(judgment),
    estimates: listOf(estimate),
    imageUrl: string,
    largeImageUrl: string,
    backImageUrl: string,
    createdAt: need(GraphQLString),
    bottles: listOf(
      object("WineBottle", {
        id,
        vintage,
        takenOutOn: { ...string, description: "Null while the Bottle is in the Cellar." },
      }),
    ),
    purchases: listOf(
      object("WinePurchase", {
        id,
        count: need(GraphQLInt),
        vintage,
        shopId: { type: GraphQLInt },
        pricePerBottle: { type: GraphQLFloat, description: "In euros." },
        purchasedOn: string,
      }),
    ),
    notes: listOf(
      object("WineNote", {
        id,
        text: string,
        vintage,
        notedOn: string,
        place: string,
        author: { ...string, description: "Null for a Former member." },
        mine: need(GraphQLBoolean),
      }),
    ),
  });

  return withMemberErrors({
    wineCollection: {
      ...need(
        object("WineCollection", {
          wines: listOf(wine),
          shops: listOf(object("WineShop", { id, name: need(GraphQLString), url: string })),
        }),
      ),
      description: "The Household's whole Wine collection; the client filters it.",
      resolve: (_: unknown, __: unknown, { req }: Context) => listWineCollection(req),
    },
  });
}

export function wineMutations(GraphQL: typeof GraphQLModule) {
  const {
    GraphQLBoolean,
    GraphQLFloat,
    GraphQLInputObjectType,
    GraphQLInt,
    GraphQLList,
    GraphQLNonNull,
    GraphQLString,
  } = GraphQL;
  const { style, judgment, estimate } = enumsOf(GraphQL);
  const need = <T extends GraphQLModule.GraphQLInputType>(type: T) => ({
    type: new GraphQLNonNull(type),
  });
  const string = { type: GraphQLString };
  const int = { type: GraphQLInt };
  const done = new GraphQLNonNull(GraphQLBoolean);

  const wineInput = new GraphQLInputObjectType({
    name: "WineInput",
    fields: {
      producer: need(GraphQLString),
      name: string,
      style: { type: style },
      grapes: {
        type: new GraphQLList(
          new GraphQLNonNull(
            new GraphQLInputObjectType({
              name: "WineGrapeInput",
              fields: { name: need(GraphQLString), share: { type: GraphQLFloat }, grapeKey: string },
            }),
          ),
        ),
      },
      region: string,
      country: string,
      appellation: string,
      estimates: { type: new GraphQLList(new GraphQLNonNull(estimate)) },
    },
  });
  const purchaseInput = new GraphQLInputObjectType({
    name: "WinePurchaseInput",
    fields: {
      count: need(GraphQLInt),
      vintage: int,
      shopName: { ...string, description: "A new name creates the Shop." },
      pricePerBottle: { type: GraphQLFloat },
      purchasedOn: string,
    },
  });
  const noteInput = new GraphQLInputObjectType({
    name: "WineNoteInput",
    fields: { text: string, vintage: int, notedOn: string, place: string },
  });

  return withMemberErrors({
    updateWine: {
      type: done,
      args: { wineId: need(GraphQLInt), wine: need(wineInput) },
      resolve: (_: unknown, args: { wineId: number; wine: WineInput }, { req }: Context) =>
        updateWine(req, args.wineId, args.wine),
    },
    setWineJudgment: {
      type: done,
      args: { wineId: need(GraphQLInt), judgment: need(judgment) },
      resolve: (_: unknown, args: { wineId: number; judgment: WineJudgment }, { req }: Context) =>
        setWineJudgment(req, args.wineId, args.judgment),
    },
    mergeWines: {
      type: done,
      description: "Moves everything of one Wine to another and deletes the first.",
      args: { fromId: need(GraphQLInt), intoId: need(GraphQLInt) },
      resolve: (_: unknown, args: { fromId: number; intoId: number }, { req }: Context) =>
        mergeWines(req, args.fromId, args.intoId),
    },
    deleteWine: {
      type: done,
      args: { wineId: need(GraphQLInt) },
      resolve: (_: unknown, args: { wineId: number }, { req }: Context) =>
        deleteWine(req, args.wineId),
    },
    addWinePurchase: {
      type: done,
      args: { wineId: need(GraphQLInt), purchase: need(purchaseInput) },
      resolve: (
        _: unknown,
        args: { wineId: number; purchase: WinePurchaseInput },
        { req }: Context,
      ) => addWinePurchase(req, args.wineId, args.purchase),
    },
    updateWinePurchase: {
      type: done,
      args: { purchaseId: need(GraphQLInt), purchase: need(purchaseInput) },
      resolve: (
        _: unknown,
        args: { purchaseId: number; purchase: WinePurchaseInput },
        { req }: Context,
      ) => updateWinePurchase(req, args.purchaseId, args.purchase),
    },
    deleteWinePurchase: {
      type: done,
      args: { purchaseId: need(GraphQLInt) },
      resolve: (_: unknown, args: { purchaseId: number }, { req }: Context) =>
        deleteWinePurchase(req, args.purchaseId),
    },
    takeOutBottle: {
      type: new GraphQLNonNull(GraphQLInt),
      description: "Takes one Bottle out of the Cellar and returns its id.",
      args: { wineId: need(GraphQLInt), vintage: int, takenOutOn: string },
      resolve: (
        _: unknown,
        args: { wineId: number; vintage?: number | null; takenOutOn?: string | null },
        { req }: Context,
      ) => takeOutBottle(req, args.wineId, args.vintage ?? null, args.takenOutOn ?? undefined),
    },
    putBottleBack: {
      type: done,
      args: { bottleId: need(GraphQLInt) },
      resolve: (_: unknown, args: { bottleId: number }, { req }: Context) =>
        putBottleBack(req, args.bottleId),
    },
    addWineNote: {
      type: done,
      args: { wineId: need(GraphQLInt), note: need(noteInput) },
      resolve: (_: unknown, args: { wineId: number; note: WineNoteInput }, { req }: Context) =>
        addWineNote(req, args.wineId, args.note),
    },
    deleteWineNote: {
      type: done,
      args: { noteId: need(GraphQLInt) },
      resolve: (_: unknown, args: { noteId: number }, { req }: Context) =>
        deleteWineNote(req, args.noteId),
    },
    updateWineShop: {
      type: done,
      args: { shopId: need(GraphQLInt), url: string },
      resolve: (_: unknown, args: { shopId: number; url?: string | null }, { req }: Context) =>
        updateWineShop(req, args.shopId, args.url ?? null),
    },
  });
}
