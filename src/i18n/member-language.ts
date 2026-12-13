/**
 * The interface language of a Payload request (GraphQL resolvers, hooks,
 * endpoints): the Household member's language setting, else the fallback
 * chain of `pickLanguage`. Server only.
 */
import type { PayloadRequest } from "payload";

import { relationshipId } from "../access/household-access";
import { DEFAULT_APP_LANGUAGE } from "../recipes/languages";
import { pickLanguage } from "./pick-language";
import { isUiLanguage, LANGUAGE_COOKIE, type UiLanguage } from "./settings";

const cache = new WeakMap<object, Promise<UiLanguage | null>>();

async function readMemberLanguage(req: PayloadRequest): Promise<UiLanguage | null> {
  if (req.user?.collection !== "product-accesses") {
    return null;
  }

  try {
    // `req.user` may hold the membership id or the populated membership.
    const membershipId = relationshipId(
      (req.user as { membership: { id: number | string } | number | string }).membership,
    );
    const membership = await req.payload.findByID({
      collection: "household-memberships",
      id: membershipId,
      depth: 0,
      overrideAccess: true,
      req,
    });

    if (membership.endedAt) {
      return null;
    }
    // A membership saved before the setting existed reads in the default language.
    return isUiLanguage(membership.language) ? membership.language : DEFAULT_APP_LANGUAGE;
  } catch {
    return null;
  }
}

/** The signed-in member's language setting; null when no member is signed in. */
export function memberLanguageOf(req: PayloadRequest): Promise<UiLanguage | null> {
  let language = cache.get(req);
  if (!language) {
    language = readMemberLanguage(req);
    cache.set(req, language);
  }
  return language;
}

function cookieValue(header: string | null | undefined, name: string): string | undefined {
  return header
    ?.split(";")
    .map((part) => part.trim().split("="))
    .find(([key]) => key === name)?.[1];
}

/** The interface language of a Payload request. See `pickLanguage` for the order. */
export async function payloadRequestLanguage(req: PayloadRequest): Promise<UiLanguage> {
  return pickLanguage({
    member: await memberLanguageOf(req),
    cookie: cookieValue(req.headers?.get("cookie"), LANGUAGE_COOKIE),
    acceptLanguage: req.headers?.get("accept-language"),
  });
}
