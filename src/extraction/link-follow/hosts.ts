/**
 * Kinds of hosts a creator links to. Link pages collect a creator's links;
 * newsletter hosts gate content behind an email sign-up; other hosts
 * (shops, apps, social networks) hold no recipe pages.
 */
export type HostKind = "instagram" | "linkPage" | "newsletter" | "other" | "website";

const LINK_PAGE_HOSTS =
  /(^|\.)(linktr\.ee|linkin\.bio|beacons\.ai|tapbio\.\w+|bio\.site|stan\.store|lnk\.bio|campsite\.bio|solo\.to|msha\.ke|linkpop\.com|withkoji\.com|later\.com|hoo\.be|snipfeed\.co|komi\.io|carrd\.co)$/i;
const NEWSLETTER_HOSTS =
  /(^|\.)(substack\.com|kit\.com|convertkit\.com|ck\.page|beehiiv\.com|mailchi\.mp|eepurl\.com|list-manage\.com|sibforms\.com|flodesk\.com|patreon\.com|buttondown\.email|ghost\.io)$/i;
const OTHER_HOSTS =
  /(^|\.)(instagram\.com|instagr\.am|facebook\.com|fb\.me|tiktok\.com|youtube\.com|youtu\.be|pinterest\.\w+|pin\.it|x\.com|twitter\.com|threads\.net|spotify\.com|apple\.com|google\.com|amazon\.\w+|amzn\.to|amzn\.eu|etsy\.com|shopify\.com|myshopify\.com|ltk\.app|liketk\.it|shopltk\.com|wonder\.com|whatsapp\.com|wa\.me|t\.me|telegram\.me|paypal\.\w+|gofundme\.com|eventbrite\.\w+|calendly\.com|bit\.ly)$/i;
/** Subdomains and paths that are not recipe sections of an own site. */
const NON_RECIPE_SUBDOMAIN = /^(shop|store|app|apps|book|books|merch|kurs|courses?|academy|members?|newsletter|news|mail)\./i;
const NON_RECIPE_PATH =
  /^\/(?:[a-z]{2}\/)?(impressum|imprint|datenschutz|privacy|legal|kontakt|contact|about|ueber-uns|shop|store|app|cookbook|kochbuch|backbuch|newsletter|podcast|kurse?|courses?|corso|corsi|cours|formation|workshops?|cart|account|login|products?|collections)(\/|$)/i;

export function hostKind(url: string): HostKind {
  let parsed: URL;

  try {
    parsed = new URL(url);
  } catch {
    return "other";
  }

  const host = parsed.hostname.toLowerCase();

  if (/(^|\.)instagram\.com$/.test(host)) {
    return "instagram";
  }

  if (LINK_PAGE_HOSTS.test(host)) {
    return "linkPage";
  }

  if (NEWSLETTER_HOSTS.test(host)) {
    return "newsletter";
  }

  if (OTHER_HOSTS.test(host) || NON_RECIPE_SUBDOMAIN.test(host)) {
    return "other";
  }

  return "website";
}

/** Legal, shop, app, or cookbook pages of an own site: not a place to find a Recipe. */
export function isNonRecipePage(url: string): boolean {
  try {
    return NON_RECIPE_PATH.test(new URL(url).pathname);
  } catch {
    return true;
  }
}

export function siteOrigin(url: string): string {
  return new URL(url).origin;
}

export function siteLabel(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}
