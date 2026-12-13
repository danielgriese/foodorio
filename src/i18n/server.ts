import config from "@payload-config";
import type { TFunction } from "i18next";
import { cookies, headers } from "next/headers";
import { createLocalReq, getPayload } from "payload";
import { cache } from "react";

import { i18nFor } from "./create-i18n";
import { memberLanguageOf } from "./member-language";
import { pickLanguage } from "./pick-language";
import { LANGUAGE_COOKIE, type Namespace, type UiLanguage } from "./settings";

/**
 * The Household member's language setting, or null when nobody is signed in.
 * Signed-out requests (no session cookie) do not touch the database.
 */
async function memberLanguage(): Promise<string | null> {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  if (!cookieStore.has("payload-token")) {
    return null;
  }

  try {
    const payload = await getPayload({ config });
    const { user } = await payload.auth({ headers: headerList });
    if (!user) {
      return null;
    }
    return await memberLanguageOf(await createLocalReq({ user }, payload));
  } catch {
    return null;
  }
}

/** The interface language of this request. See `pickLanguage` for the order. */
export const requestLanguage = cache(async (): Promise<UiLanguage> => {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);

  return pickLanguage({
    member: await memberLanguage(),
    cookie: cookieStore.get(LANGUAGE_COOKIE)?.value,
    acceptLanguage: headerList.get("accept-language"),
  });
});

/** `t` for a server component, `generateMetadata`, or a route handler. */
export async function getT<Ns extends Namespace>(namespace: Ns): Promise<TFunction<Ns>> {
  return i18nFor(await requestLanguage()).getFixedT(null, namespace);
}

/** `t` for a known language, for code that has no Next.js request scope. */
export function fixedT<Ns extends Namespace>(language: UiLanguage, namespace: Ns): TFunction<Ns> {
  return i18nFor(language).getFixedT(null, namespace);
}
