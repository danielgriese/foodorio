# Instagram "link in bio": find the Recipe on the creator's website

_Researched 2026-12-12 for [danielgriese/foodorio#39](https://github.com/danielgriese/foodorio/issues/39). Code read at commit `8a91282`. This is a product and technical assessment, not legal advice._

Markers used below:

- **[confirmed]** — seen in a real fetch on 2026-12-12 or in the code at `8a91282`.
- **[not confirmed]** — reasoned, from documentation only, or not testable here.

All live fetches used `curl` with the repo's honest User-Agent `Mozilla/5.0 (compatible; RecipeCapture/1.0)` (from `src/sources/public-fetch.ts`) and `accept-language: de,en;q=0.8`. They ran from a developer machine on a residential network, **not** from Vercel. Instagram and Cloudflare often treat data-centre IPs differently, so every Instagram result below is **[not confirmed] from Vercel**.

## Answer

The automatic path is feasible for most cases inside the hard limits. It is not complete.

1. **Instagram post (works today):** the embed gives the caption and the creator handle without login. **[confirmed]**
2. **Creator profile (works from a dev machine):** the public profile page embeds the creator's bio links (`bio_links[].url`), full name, and bio text in its HTML. All 7 tested profiles returned HTTP 200 with the links. **[confirmed]** The format is undocumented and can change. Instagram's terms forbid automated collection. This is the same risk posture as the adapter's existing post-page fallback. It needs the owner's explicit OK.
3. **Link pages:** Linktree is server-rendered and gives link titles plus URLs. **[confirmed]** Later's linkin.bio is a JavaScript-only shell. **[confirmed]** Beacons returned a Cloudflare 403. **[confirmed]** For the last two, use the bio text, a remembered Creator website, or the member.
4. **Finding the Recipe on the site:** the WordPress REST search, recipe sitemaps, and archive pages worked on 3 of 3 tested creator sites. Site search pages (`?s=`, `/suche`) were either disallowed in `robots.txt` or rendered by JavaScript. **[confirmed]**
5. **Paywall:** paywalled sites ship the full Recipe in JSON-LD with `isAccessibleForFree: false`. **The current recipe-website adapter reads it anyway.** This is an existing gap. Fix it first. **[confirmed]**
6. **Data model:** a Recipe has exactly one Source today (`recipes.source`, `unique`). Two Sources need one additive field. **[confirmed]**

## 1. What the Instagram adapter reads today

Code: `src/extraction/adapters/instagram.ts`. **[confirmed]**

| Data | Response | How |
| --- | --- | --- |
| Caption | `https://www.instagram.com/p/<code>/embed/captioned/` | `.Caption` element, minus username and comments |
| Creator handle | same embed | `.UsernameText` |
| Thumbnail | same embed | `.EmbeddedMediaImage[src]` |
| Fallback caption + handle | post page `/p/<code>/` or `/reel/<code>/` | `og:description` quotes "`handle on date: "caption"`" |
| Creator full name | **not read** | — |
| Bio links | **not read** | — |

The adapter already follows up to 2 direct URLs in the caption (`captionLinks`). It **excludes** `linktr.ee` and `tapbio.*` hosts. If a linked page yields ingredients, the draft uses that page. The draft still keeps only the Instagram URL as its Source.

Live embed test, 8 posts from 4 creators: all returned HTTP 200 with caption and handle. **[confirmed]**

| Post | Caption pattern | Notes |
| --- | --- | --- |
| `pinchofyum/DHt0tVpxKDl` | "find it on my website! https://pinchofyum.com/ridiculously-good-air-fryer-chicken-breast" | Direct link. The current adapter already handles this case. |
| `pinchofyum/DMkwu3hxGmq` | "best way to get this immediately is at the link in my bio" | Link in bio. Linktree target is a `kit.com` email form (gated). |
| `minimalistbaker/Dg0rnhtIxPT` | "VEGAN Biscuits & Gravy …" | No link. Dish name is in the caption. |
| `minimalistbaker/DgIZOM6IGeC` | "Spinach & Artichoke DIP, made vegan!" | No link. Dish name is in the caption. |
| 4 others | Cookbook, shop, and app promotions | Not Recipes. |

### Profile page: bio links are reachable

Request: `GET https://www.instagram.com/<handle>/`, `accept: text/html`. Each response was about 740 KB of HTML with a JSON fragment `"bio_links":[{"url": …, "title": …, "link_type":"external"}]`. No field `external_url` appeared. **[confirmed]**

| Handle | Status | `bio_links[].url` | Kind |
| --- | --- | --- | --- |
| pinchofyum | 200 | `https://linktr.ee/pinchofyum` | Linktree |
| minimalistbaker | 200 | `https://linkin.bio/minimalistbaker` | Later linkin.bio |
| cookieandkate | 200 | `https://linkin.bio/cookieandkate` | Later linkin.bio; bio text says "cookieandkate.com" |
| halfbakedharvest | 200 | `https://www.halfbakedharvest.com/cookbook/`, `https://app.wonder.com/…` | Own site (cookbook page) + third party |
| eatwithclarity | 200 | `http://eatwithclarity.com/` | Own blog |
| einfachbacken | 200 | `https://www.einfachbacken.de/` + app, shop, legal pages | Own site (German) |
| zuckerjagdwurst | 200 | `https://www.zuckerjagdwurst.com/de/archiv/1` + shop, newsletter | Own site (German) |
| eat.this | 200 | `[]` | No bio link |

The same HTML also held `full_name` and `biography`. About 10 Instagram requests in a few minutes got no refusal. Rate limits under real use are **[not confirmed]**.

Risks:

- The `bio_links` JSON is an internal page format, not an API. It can change without notice. **[not confirmed]** how long it stays.
- Instagram's Terms of Use forbid automated collection without permission ([Instagram Terms](https://help.instagram.com/581066165581870), cited in `docs/research/instagram-capture.md`). The existing post-page fallback already reads Instagram HTML. The owner must decide whether one profile fetch per Capture is acceptable.
- Vercel IPs may get a login wall or HTTP 429. **[not confirmed]**

## 2. Alternatives when the profile link is not reachable

Ranked by value for effort. All stay inside the limits.

1. **Links and domains in the caption.** Already done for full URLs. Extend it two ways: accept link-collection hosts (resolve them, see §3), and detect bare domains ("recipe on cookieandkate.com"). Cost: none. **[confirmed]** feasible.
2. **Domains in the bio text.** `cookieandkate`'s bio names "cookieandkate.com" while its bio link is a JavaScript-only Later page. A regex finds this. **[confirmed]** on 1 profile.
3. **Creator website memory per Household.** Store `handle → website origin` after the first success or after the member enters it. Every later Capture from that creator skips the profile fetch. It also gives a reliable path when Instagram blocks Vercel. Cost: one small collection or a JSON field on Households. **[not confirmed]** (design).
4. **Ask the member once.** When no website is found, the draft asks: "Where does @handle publish recipes? Paste the website." The answer fills the Creator website memory. **[not confirmed]** (design).
5. **Model-assisted web search.** The AI SDK OpenAI provider has `openai.tools.webSearch()` on the Responses API, with `filters.allowedDomains` ([AI SDK OpenAI provider](https://ai-sdk.dev/providers/ai-sdk-providers/openai)). Price: $10 per 1,000 calls plus search content tokens ([OpenAI pricing](https://developers.openai.com/api/docs/pricing)). It uses the existing OpenAI account but is a new paid capability, so it needs the owner's OK. The Bing Search API is no longer an option: Microsoft retired it on 2025-08-11 ([Microsoft Learn](https://learn.microsoft.com/en-us/lifecycle/announcements/bing-search-api-retirement)). Brave Search API is a separate new vendor. **[not confirmed]** match quality; not tested.
6. **Bookmarklet on the creator's page.** The member opens the blog page in their own browser and runs "Capture this page". This works today for blocked sites and the member's own subscriptions (`src/capture/bookmarklet.ts`). Linking it to the Instagram Capture needs the draft to accept a second page. **[confirmed]** the bookmarklet exists; the link-up is design.

## 3. From the website or link page to the Recipe page

### Link-collection pages

| Service | Result with honest fetch | Usable |
| --- | --- | --- |
| Linktree (`linktr.ee/pinchofyum`) | 200, 374 KB, `__NEXT_DATA__` JSON with `props.pageProps.links[]` = 30 `{title, url}` | **Yes** **[confirmed]** |
| Later linkin.bio (`linkin.bio/minimalistbaker`, `/cookieandkate`) | 200, 6.4 KB JavaScript shell, generic `og:title` "My Link in Bio Page", no links | **No** without JavaScript **[confirmed]** |
| Beacons (`beacons.ai/feelgoodfoodie`) | 403, Cloudflare error page | **No** **[confirmed]** for this profile; whether the profile exists is **[not confirmed]** |
| bio.site, Stan | Tested guesses returned 404 | **[not confirmed]** — no real example found |

Linktree link titles are often dish names ("Chopped Thai Chicken Salad", "Pumpkin Rigatoni with Rosemary Walnut Crispies"). Match the caption's dish name against them first. That is one fetch and no site crawl.

### Candidate discovery on the creator's site

Tested on 3 real creator sites. Each row is a real fetch. **[confirmed]**

| Method | minimalistbaker.com (WordPress) | einfachbacken.de (Drupal + Next.js, German) | zuckerjagdwurst.com (Next.js, German) |
| --- | --- | --- | --- |
| WordPress REST `GET /wp-json/wp/v2/search?search=<dish>` | **200, JSON. First hit "Vegan Biscuits and Gravy" → correct page** (0.7 s) | 404 | 404 |
| Site search page (`?s=`, `/suche?search=`, `/de/suche?q=`) | 200, 335 KB HTML | 200, but results render by JavaScript (no result links in HTML). `robots.txt` disallows `/search/` | 200, results render by JavaScript |
| `sitemap.xml` | `sitemap_index.xml` → `post-sitemap.xml`, `post-sitemap2.xml` | `recipes/sitemap.xml`: 3,150 recipe URLs with descriptive slugs; "zimtschnecken" matched 5 slugs | 500 Internal Server Error |
| Archive / listing page | — | — | `/de/archiv/1` (the bio link itself): 24 recipe links per page |
| Recipe page JSON-LD | `Recipe` with `recipeIngredient` | `Recipe` in `@graph`, 15 ingredients, 4 steps | `Recipe` |

Also checked: `pinchofyum.com/robots.txt` disallows `/?s=*` and `/search/` for all agents. The WordPress REST path is not disallowed there. **[confirmed]**

Conclusions:

- Skip HTML site search. It is often disallowed and often JavaScript-rendered.
- Order of discovery: (1) link-page titles, (2) WordPress REST search, (3) sitemap slugs and `<image:title>`, (4) the bio-link page's own links (archive pages). Respect `robots.txt` for every discovery fetch, because this step behaves like a small crawler. `fetchPublic` does not check `robots.txt` today. **[confirmed]**
- The recipe-website adapter then reads the chosen page through the normal path (JSON-LD first).

### Matching the dish name

1. Get the dish name. The model already returns a short title from the caption (the hint in `instagram.ts` asks for it). For `minimalistbaker/Dg0rnhtIxPT` the dish name is plain in the caption. For `pinchofyum/DHt0tVpxKDl` the caption has no dish name ("the only way I like to make chicken"), but a direct link. **[confirmed]**
2. Score candidates cheaply. Normalize titles and slugs (lowercase, strip accents and stop words, German compounds as-is). Keep the top 5 by token overlap.
3. Let the model choose. Send the caption and the top 5 `{title, url}` to `generateText` with structured output: `{ index | null, confidence }`. One call, small input. Treat "null" as "not found".
4. Verify. Fetch the chosen page. Accept it only when the JSON-LD `Recipe.name` also matches the dish name. A wrong match is worse than no match.

Cost: about 1 extra small model call per Capture. **[not confirmed]** accuracy — needs the owner's real examples.

### Budget for one Workflow run

Proposal, as one durable step with its own retry policy:

- At most 1 Instagram profile fetch, 1 link page, 1 `robots.txt`, 3 discovery fetches, 2 candidate pages. Total 8 fetches.
- 45 s wall time for the step. `fetchPublic` already times out each request at 15 s.
- Sitemaps: read at most 2 child sitemaps, 3 MB each (einfachbacken's recipe sitemap is 562 KB).
- Stop at the first verified match.

The Workflow SDK runs each `"use step"` function durably, so the search can be its own step after `extractSource` without changing the outer flow in `src/workflows/capture-extraction.ts`. **[not confirmed]** exact step-time limits on the current Vercel plan.

## 4. Paywall and end states

### Paywall detection

Live tests on chocolate-chip-cookie pages. **[confirmed]**

| Site | Status | JSON-LD `Recipe` | `isAccessibleForFree` | Ingredients in JSON-LD |
| --- | --- | --- | --- | --- |
| cooking.nytimes.com | 200 | yes | `false` | 11, plus 4 steps |
| americastestkitchen.com | 200 | yes | `false`, `hasPart.cssSelector: ".paywall-hidden"` | 19, plus 4 steps |
| bonappetit.com | 200 | yes | `true` | 10 |
| seriouseats.com | **402**, "access issue" page | — | — | — |
| zeit.de (Wochenmarkt) | **403** | — | — | — |

Google's paywalled-content guidance says publishers mark gated content with `isAccessibleForFree: false` and `hasPart.cssSelector`, so that Googlebot can index content that users cannot see ([Google Search Central](https://developers.google.com/search/docs/appearance/structured-data/paywalled-content)). The full Recipe in this JSON-LD is meant for the search engine, not for a non-subscriber.

**Existing gap:** `src/extraction/structured-data.ts` and `recipe-website.ts` do not look at `isAccessibleForFree`. A server Capture of the NYT Cooking URL above would import the paywalled Recipe today. **[confirmed]** by code search (`grep isAccessibleForFree src` finds nothing) and by the live JSON-LD. This conflicts with the rule in `src/extraction/types.ts`: "Never bypass logins, paywalls, or crawler restrictions."

Rule to implement (server fetch only):

1. If any JSON-LD node on the page (Recipe, WebPage, Article) has `isAccessibleForFree: false`, the result is **paywalled**. Keep title, image, and site name. Drop ingredients and steps.
2. If the response is 401, 402, or 403, the result is **blocked**. Offer the bookmarklet.
3. If the page has an email form and no Recipe (for example the `kit.com` page "Trader Joe's Meal Plan (Free!)"), the result is **gated**. Treat it like paywalled.
4. Bookmarklet pages (`kind: "page"`) come from the member's own browser and subscription. Do not apply rule 1 there. **[not confirmed]** — owner decision.

### What the Capture draft says

| End state | Draft content | Member message (draft) |
| --- | --- | --- |
| Found and extracted | Recipe from the website. Sources: Instagram post + website page. | "Recipe found on minimalistbaker.com via @minimalistbaker's profile. Check that it is the same dish." |
| Found but paywalled | Title, image, site name. No ingredients or steps. Website URL kept. | "The recipe is on cooking.nytimes.com behind a subscription. Foodorio stopped there. If you subscribe, open the page and use 'Capture this page'." |
| Blocked (402/403) | As above. | "cooking-site.com does not let Foodorio read the page. Open it and use 'Capture this page', or paste the text." |
| Website found, Recipe not found | Caption-only draft (today's behaviour). Website remembered. | "Foodorio looked on eatwithclarity.com but found no recipe matching 'Lemon Orzo'. Paste the recipe link if you find it." |
| No website found | Caption-only draft. | "@handle's profile links to no recipe website Foodorio can read. Paste the website once, and Foodorio remembers it for this creator." |

Each message says what Foodorio tried, where it stopped, and one next action.

## 5. Data model

### Today **[confirmed]**

- `recipes.source`: relationship to `sources`, `required`, **`unique`**. One Source per Recipe, one Recipe per Source.
- `source-snapshots.source`: relationship, **`unique`**. One snapshot per Source.
- `sources.identityKey` = `<householdId>:<normalizedUrl>`, unique. Recapture finds the Source by `normalizedUrl`, then the Recipe by `recipes.source` (`src/capture/capture-drafts.ts`).
- `capture-drafts` holds one `sourceUrl` / `normalizedUrl` / `identityKey`.
- The detail screen shows one attribution line from `sourcePlatform(source.normalizedUrl, recipe.publisher, source.kind)` (`src/components/recipe-detail-app.tsx`).

### Smallest change

1. **Recipe:** add `alsoSeenOn` — relationship to `sources`, `hasMany`. Keep `source` as the Source of the cooking instructions (the website page). This matches the glossary: a Source is "the origin … of a Recipe's cooking instructions". The Instagram post is where the member found it.
2. **Uniqueness:** a `beforeValidate` hook rejects a Source that is already `source` or `alsoSeenOn` of another Recipe. Payload's `unique` does not apply across hasMany rows.
3. **Lookup:** recapture finds the Recipe where `source = id OR alsoSeenOn contains id`. Capturing the Instagram URL again, or the website URL directly, both open the same Recipe.
4. **Delete guard:** `preventDeletingUsedSource` checks both fields.
5. **Capture draft:** add `linkedUrl` (text) and `linkedNormalizedUrl` (text, indexed). On confirm, create or reuse both Sources. Create the snapshot for the website Source only. The Instagram Source gets no snapshot.
6. **Creator website memory:** new collection `creator-websites` `{household, platform, handle, websiteOrigin, linkPageUrl}`, unique on `household + platform + handle`. Or a JSON field on Households if the owner wants fewer tables.

Migration impact: additive only. Payload's Postgres adapter stores a hasMany relationship in the `recipes_rels` join table. No backfill. Existing Recipes keep one Source. **[not confirmed]** exact generated SQL — run `payload migrate:create` to see it.

Edge case: if the website is paywalled or not found, `source` stays the Instagram post and `alsoSeenOn` holds the website URL (when known). If the member later captures the website page with the bookmarklet, swap them on confirm.

Glossary: add a short term, for example **Discovery Source** — "a Source where a Household member found a Recipe whose instructions come from another Source." Owner to confirm the word.

### Detail screen labels

- Primary line: "Recipe from minimalistbaker.com" with the existing "Open original" action.
- Secondary line: "Seen on Instagram · @minimalistbaker" linking to the post.
- When only the Instagram Source exists: today's single line, unchanged.

## 6. Future idea: Recipe from the video itself

Feasibility only, no design. The tested behaviour of the official embed player, and the facts for keeping the video file or picking a cover frame, are in `docs/research/instagram-video.md`.

- **Video access:** the embed HTML of some reels holds a signed Instagram CDN `.mp4` URL (3 of 8 embeds had one; `pinchofyum/DMkwu3hxGmq` did). **[confirmed]** Downloading it is the blocker. The earlier decision in `docs/research/instagram-capture.md` excludes background video downloads. Meta's Developer Policies forbid using the platform "simply to display, import, or back up user content" without permission. Inside the hard limits, the honest path is a video file that the member uploads.
- **Transcription:** AI SDK `transcribe()` with OpenAI `gpt-4o-mini-transcribe` costs $0.003 per minute; `gpt-4o-transcribe` costs $0.006 per minute ([OpenAI pricing](https://developers.openai.com/api/docs/pricing)). A 90 s reel costs under $0.01 to transcribe. **[confirmed]** prices; quality on German voice-over **[not confirmed]**.
- **Frames:** many reels show quantities only as on-screen text. Sampling 6–10 frames into the existing vision model is about the same cost as a photo Capture today. **[not confirmed]** accuracy.
- **Storing the video for display:** the glossary allows Source media caching "only when permitted". Instagram gives no such permission. Use the official embed for display instead. Storage cost in Vercel Blob is small; the blocker is permission, not money.
- **Legal note for private use:** private household use lowers the practical risk but does not change Instagram's terms. Treat this as the owner's own risk decision.

## 7. Recommended build plan

Vertical slices. Each slice is mergeable alone. Estimates are for an agent with the existing test setup; double them for a human new to the code.

| # | Slice | User-visible result | Effort |
| --- | --- | --- | --- |
| 1 | **Paywall guard** in `structured-data.ts` / `recipe-website.ts`: `isAccessibleForFree: false` and 401/402/403 become clear end states | Paywalled pages stop with "behind a subscription" instead of importing | ~2 h |
| 2 | **Two Sources per Recipe**: `alsoSeenOn`, lookup, delete guard, draft `linkedUrl`, detail labels; today's caption-link path now saves both Sources | A caption-linked Recipe shows "Recipe from site" and "Seen on Instagram"; recapture of either URL opens it | ~1 day |
| 3 | **Link pages in the caption**: stop excluding `linktr.ee`; parse Linktree `__NEXT_DATA__`; match titles; verify JSON-LD name | Captions with a Linktree link find the Recipe | ~4 h |
| 4 | **Profile bio links + Creator website memory** (needs owner OK on the profile fetch) | "Link in bio" posts find the creator's site by themselves; later Captures skip the profile | ~1 day |
| 5 | **Site discovery + model matching + budget**: WordPress REST, sitemaps, archive links, `robots.txt`, one step with limits; all 5 end-state messages | "Rezept in der Bio" posts land on the right blog Recipe | ~1.5 days |
| 6 | **Ask the member once** when no website is found; fill the memory | One paste per creator fixes all later Captures | ~3 h |

Do slice 1 first. It fixes an existing rule violation. Slices 3–6 depend on slice 2.

## Questions only the owner can answer

1. **Instagram profile fetch:** is one automated read of the public profile page per Capture acceptable, given Instagram's terms? (Slice 4 depends on it. Slices 3, 5, and 6 work without it.)
2. **Paywall rule:** confirm that JSON-LD marked `isAccessibleForFree: false` counts as paywalled even though the data is in the page. Should the bookmarklet, run with your own subscription, still import such pages?
3. **Primary Source:** should the website page be the Recipe's Source and Instagram the "seen on" Source (recommended), or the other way round?
4. **Web search:** may Foodorio use OpenAI web search ($10 per 1,000 searches plus tokens) as a last resort, or stay without it?
5. **Gated pages:** "Comment SAVE for a DM" and newsletter-form pages — stop like a paywall (recommended)?
6. **Match confidence:** auto-select the best match, or show the member 2–3 candidates when the model is unsure?
7. **Glossary term** for the "seen on" Source (suggestion: Discovery Source).

### Examples that help most

Send Instagram post links, grouped like this:

1. **Link in bio → Linktree**, where you found the Recipe by name. Include the final Recipe URL you found.
2. **Link in bio → Later linkin.bio, Beacons, Stan, or another link page.** These are the cases this research could not solve automatically.
3. **German creators with their own blog** ("Rezept in der Bio"), especially non-WordPress sites.
4. **Paywall cases**, with the site name and whether you have a subscription there.
5. **Captions without a dish name** (only "this chicken" or emojis), with the Recipe you found.
6. **Cases where you gave up**, and why.

For each, the final Recipe URL is the most useful extra detail. It lets the matching step be tested against a known answer.

## Sources

- Code at `8a91282`: `src/extraction/adapters/instagram.ts`, `src/extraction/adapters/recipe-website.ts`, `src/extraction/types.ts`, `src/sources/public-fetch.ts`, `src/workflows/capture-extraction.ts`, `src/collections/Recipes.ts`, `src/collections/Sources.ts`, `src/collections/SourceSnapshots.ts`, `src/collections/CaptureDrafts.ts`, `src/capture/capture-drafts.ts`, `src/components/recipe-detail-app.tsx`, `src/capture/bookmarklet.ts`.
- Earlier research: `docs/research/instagram-capture.md`, `docs/research/recipe-website-capture.md`.
- [Google Search Central: Subscription and paywalled content](https://developers.google.com/search/docs/appearance/structured-data/paywalled-content)
- [AI SDK: OpenAI provider, web search tool](https://ai-sdk.dev/providers/ai-sdk-providers/openai)
- [OpenAI API pricing](https://developers.openai.com/api/docs/pricing)
- [Microsoft Learn: Bing Search API retirement](https://learn.microsoft.com/en-us/lifecycle/announcements/bing-search-api-retirement)
- [Instagram Terms of Use](https://help.instagram.com/581066165581870)
- Live fetches on 2026-12-12 with `curl` and the repo User-Agent: Instagram profiles and embeds listed in §1; `linktr.ee/pinchofyum`, `linkin.bio/minimalistbaker`, `linkin.bio/cookieandkate`, `beacons.ai/feelgoodfoodie`; `minimalistbaker.com`, `pinchofyum.com`, `einfachbacken.de`, `zuckerjagdwurst.com` (REST, search, sitemap, robots, recipe pages); paywall pages in §4. Test scripts stayed in the session scratchpad and are not committed.
