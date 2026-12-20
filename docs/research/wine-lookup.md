# Wine lookup: where a Capture can find a Wine's details and rating

Checked 2026-12-20 against first-party docs, pricing pages, terms, and robots.txt files. Answers issue #70 (map #69). This is a technical and product assessment, not legal advice.

## Decision

Use **Gemini through the existing AI SDK Google provider** as the lookup, in two tiers:

1. **Default: one plain Gemini call, no Search grounding.** It fills the stable facts of a Wine from producer and name: grapes, region, country, colour, style, and a sweetness/body description. Mark the result as an **Estimate**, the same as Recipe estimates. A member can correct it. Cost: about $0.002 a Wine. No terms block storing the result.
2. **Optional: no stored rating or price from outside.** The Household's own rating is the rating that counts (map #69: "The Household judges a Wine once"). For a community rating or a current price, give the member an **outbound link** to a Vivino or Wine-Searcher search for "producer name vintage". The link costs nothing and needs no agreement.

Optionally, add the free **LWIN** database (Liv-ex, CC BY 4.0) later as a local identity and region check for well-known wines. It is not needed for the first build.

Ruled out:

- **Vivino**: no public API, and the terms forbid automated access. See below.
- **Scraping Wine-Searcher**: the terms forbid it. The official API is a paid trade product, priced for merchants, not for a household app.
- **Gemini with Google Search grounding as a stored source**: technically good for ratings and prices, but the Gemini API terms do not let an app store grounded results as record data, and they require the Search Suggestions to show with each result. It fits a live "look it up now" screen, not a field on the Wine.

## What a lookup needs

- Input: producer, name, and vintage read from the label photos.
- Wanted output: grapes, region, style, a rating, and a typical price.
- Note from `CONTEXT.md` / map #69: the vintage belongs to Bottles and Wine purchases, not to the Wine. Grapes, region, and style belong to the Wine and hardly change between vintages. Rating and price change with each vintage. So the two halves of the wanted output have different owners and different lifetimes.
- Budget: the Capture already limits page bytes (`src/capture/page-capture-budget.ts`). A lookup must also be bounded: one model call, a fixed time limit, and (if grounding is ever used) a cap on Search queries.

## Source by source

### 1. Vivino

| Question | Finding |
| --- | --- |
| Public API | None. No developer portal or documented API. Third-party scrapers call internal JSON endpoints such as `/api/explore/explore` ([API directory profile](https://apis.io/providers/vivino/), [parse.bot listing](https://www.parse.bot/marketplace/45a5703b-2808-49ff-b11b-d7714c3b5dcd/vivino-com-api)). These are secondary sources; Vivino itself publishes nothing about an API. |
| Terms on automated access | **Forbidden.** Section 6 (Acceptable Use) of the [Vivino Terms](https://www.vivino.com/terms), version 1.1, effective 18 May 2026, bars access "through automated means, scraping tools, crawlers, or bots" unless Vivino authorizes it. The search-engine carve-out does not cover commercial use of the data. Use of Vivino data to train or develop AI systems is also barred. |
| robots.txt | [robots.txt](https://www.vivino.com/robots.txt) does not block `/search/wines` or `/w/` pages for `*`, but blocks `/prices/`, `/reviews/`, `/ajax/`, and blocks many AI crawlers (ClaudeBot, CCBot, Applebot-Extended, and others) from the whole site. robots.txt does not override the terms. |
| What a page shows | One manual fetch of a search page ([example](https://www.vivino.com/search/wines?q=penfolds+bin+389+2019)) showed, per result: producer, wine name and vintage, region and country, average rating, rating count, and a shop price. Grapes are on the wine page, not on the search card. |
| Cost | Not applicable: no licensed route. |

**Verdict: ruled out** as a server source. A plain outbound link to a Vivino search is fine; the member's own browser opens it.

### 2. Wine-Searcher

| Question | Finding |
| --- | --- |
| Official API | Yes, a paid trade product ([Wine Data API & Pricing](https://www.wine-searcher.com/trade/api)). Current products: **Wine Check API** (aggregate prices and product details for one specific product) and **Market Price API** (merchant offers, first 24 merchants, lowest price first). REST, API key, XML by default or JSON. Merchant offers match the free (non-PRO) website search ([API documentation and terms](https://www.wine-searcher.com/ws-api-terms-of-use.lml)). |
| Fields | Price data (average/aggregate), critic score aggregate, grape, region, and merchant offers ([API directory summary](https://apis.io/providers/wine-searcher/)). The full field list sits behind the trade pages. |
| Trial and limits | Free trial: 100 calls a day for 5 days ([Trade FAQ](https://www.wine-searcher.com/trade/faq)). The [2018 API order form](https://www.wine-searcher.com/images/for-trade/WS-3-API-Order-3.pdf) lists tiers of 500, 1,000, and 5,000 calls a day. |
| Cost | The 2018 order form lists **$250 a month** for the 500-calls-a-day tier. A 2026 third-party listing says "from about $335 a month" (unverified). Either way it is a fixed monthly cost, not a per-call cost. Wine-Searcher's own pages could not be fetched for this check (they return 403 to automated fetches), so confirm the price with Wine-Searcher sales. |
| Terms on scraping | **Forbidden.** The [Terms of Use](https://www.wine-searcher.com/user-terms) bar any "robot, spider, scraper, or other unauthorized automated means". The [Policies / Fair Use](https://www.wine-searcher.com/policies) page repeats this and treats over 1,500 searches a month as excessive for a normal user. |
| robots.txt | [robots.txt](https://www.wine-searcher.com/robots.txt) blocks `/ajax/`, `/json-*/`, `/site-search*` for `*`, and blocks ClaudeBot and GPTBot from all but the home page. |
| Linking | Wine-Searcher runs a [link program](https://www.wine-searcher.com/trade/wine-link) for sites that link to its search. An outbound link needs no API. |

**Verdict: the API is the only licensed source of live prices and aggregated critic scores, but its fixed monthly fee (about $250–$335) does not fit a household app.** Scraping is ruled out by the terms. Keep the API as a later option if price tracking becomes a product goal.

### 3. Gemini, with and without Google Search grounding

Foodorio already calls Gemini through `@ai-sdk/google` (`src/extraction/models.ts`). A lookup needs no new vendor.

**How grounding works in the AI SDK.** Add the provider tool `google.tools.googleSearch({})` to `generateText`. Cited sources come back in the standard `sources` field. `providerMetadata.google.groundingMetadata` holds `webSearchQueries`, `searchEntryPoint` (the Search Suggestions HTML), and `groundingSupports` (text segments with `groundingChunkIndices` and `confidenceScores`). `google.tools.urlContext({})` can read up to 20 URLs and combines with Search ([AI SDK Google provider docs](https://ai-sdk.dev/providers/ai-sdk-providers/google-generative-ai)). Gemini 3.5 Flash-Lite, the current default text model, supports Search grounding ([Gemini docs: Grounding with Google Search](https://aistudio.google.com/docs/google-search)). The docs do not state that Search grounding and a JSON response schema work together in one call; test this before relying on it.

**Cost per lookup** ([Gemini API pricing](https://aistudio.google.com/docs/pricing), paid tier):

| Variant | Price basis | About per Wine |
| --- | --- | --- |
| Plain call, `gemini-3.5-flash-lite` | $0.30 / 1M input, $2.50 / 1M output tokens | ~1,000 in + ~500 out tokens = **~$0.002** |
| Grounded call, Gemini 3.x | Tokens as above, plus **$14 per 1,000 Search queries** after 5,000 free queries a month (shared across Gemini 3+ models). Billed per query the model runs, also uncited ones; one prompt can run several. Default cap 1,500 queries a day per project. | 1–3 queries = **$0 inside the free allowance, else ~$0.016–$0.045** |
| Grounded call, Gemini 2.5 Flash-Lite | Per grounded prompt: 1,500 free a day, then $35 per 1,000 prompts | ~$0.035 after the free allowance |

Grounding input tokens are not charged. At household volume (a few Wines a week), grounded lookups would stay inside the 5,000 free queries a month.

**Reliability.**

- Without grounding: the model knows the grapes, region, and style of well-known producers and appellations well. These facts are stable and change little between vintages. For small producers it guesses. Ratings and prices from model memory are not reliable and must not be stored or shown as facts.
- With grounding: the model can cite a current page (often Vivino, Wine-Searcher, or a shop) for a rating and price. The answer is only as good as the pages Search finds, and the model can still mix up vintages or cuvées. The `confidenceScores` and `sources` help a member check.

**Terms: the deciding point.** The [Gemini API Additional Terms](https://aistudio.google.com/docs/terms) (effective 23 March 2026), section "Grounding with Google Search":

- The app must show Grounded Results only together with their Search Suggestions, to the end user who sent the prompt.
- The app must not "cache, frame, syndicate, resell, analyze, train on" Grounded Results, and must not change them or mix other content into them, unless Google permits it in writing.
- Storage of the text is allowed for up to two years only to evaluate the display, to keep the end user's chat history, or for a temporary resubmission in a function call. Other storage only as far as the law requires.

So a grounded rating or price **cannot become a stored field on the Wine or the Bottle**, and the app cannot re-format it silently into its own UI. A plain (ungrounded) Gemini answer has no such limit; it is ordinary model output under the general Gemini terms.

**Verdict:** plain Gemini is the recommended default for grapes, region, and style. Grounded Gemini fits only a live, on-demand "look up rating and price" view that shows the answer with its Search Suggestions and sources and stores nothing. That view is optional; an outbound link gives the member nearly the same thing for free.

### 4. Open data worth a look

| Source | What it gives | Licence and cost | Fit |
| --- | --- | --- | --- |
| **LWIN** (Liv-ex Wine Identification Number) | Over 200,000 wines and spirits with a stable id, a consistent display name, and metadata for producer, region, colour, and classification (exact column names not checked). Vintage is a separate field added to the id, not part of the core list. XLSX download. ([LWIN overview](https://www.liv-ex.com/lwin/), [download](https://www.liv-ex.com/lwin-database-download/)) | Free. **CC BY 4.0**: commercial use allowed with attribution ([licence page](https://www.liv-ex.com/lwin-creative-commons-licence/)). | Good identity and region data for fine and classic wines. Weak on everyday supermarket wines. No grapes, no rating, no price. A later add-on, not the first build. |
| **Open Food Facts** | Products by barcode (EAN on the back label), with names, brand, and sometimes label photos. Wines are a small part of the data. ([API docs](https://openfoodfacts.github.io/openfoodfacts-server/api/)) | Free. ODbL database, CC BY-SA images. 15 product reads a minute per IP; a custom User-Agent is required. | Only useful if the Capture reads a barcode. Sparse wine coverage. Not worth it now. |
| **CellarTracker** | A large community wine database (more than 3 million wines, per [CellarTracker](https://www.cellartracker.com/gettingstarted.asp)). | No public API or export terms found. | Not usable without an agreement. |

## Recommended lookup shape

1. The Capture reads producer, name, and vintage from the label photos (existing vision model).
2. One plain Gemini call (the `text` model kind, structured output) returns grapes, region, country, colour, style, and a short description. The call has a fixed time limit. The fields are saved on the Wine as an **Estimate**, editable by a member.
3. The Wine page shows two outbound links: "Vivino" and "Wine-Searcher", each a search for "producer name vintage". Foodorio stores no outside rating or price.
4. The Household rating and the Wine purchase prices (what the Household paid) are the rating and price Foodorio stores. They answer "was it good" and "what did we pay" better than an outside average.
5. Later, if wanted: an on-demand grounded view for "current rating and price", shown with its Search Suggestions and not stored. Or the Wine-Searcher API, if price tracking becomes worth a monthly fee.

## Open questions for the map

- Does the map want an outside rating at all, given that the Household rates each Wine itself? If not, step 5 drops.
- Should the lookup prompt take the vintage? It helps the model pick the right cuvée, but the fields it fills belong to the Wine, not the vintage.
- Test before build: does `gemini-3.5-flash-lite` fill grapes and region correctly for a sample of 20 labels from the demo set, including small producers?

## Sources

- Vivino Terms of Use: https://www.vivino.com/terms
- Vivino robots.txt: https://www.vivino.com/robots.txt
- Vivino search page (one manual fetch): https://www.vivino.com/search/wines?q=penfolds+bin+389+2019
- Wine-Searcher Wine Data API & Pricing: https://www.wine-searcher.com/trade/api
- Wine-Searcher API documentation and terms: https://www.wine-searcher.com/ws-api-terms-of-use.lml
- Wine-Searcher Trade FAQ: https://www.wine-searcher.com/trade/faq
- Wine-Searcher API order form (2018): https://www.wine-searcher.com/images/for-trade/WS-3-API-Order-3.pdf
- Wine-Searcher Terms of Use: https://www.wine-searcher.com/user-terms
- Wine-Searcher Policies: https://www.wine-searcher.com/policies
- Wine-Searcher robots.txt: https://www.wine-searcher.com/robots.txt
- Wine-Searcher link program: https://www.wine-searcher.com/trade/wine-link
- Gemini API pricing: https://aistudio.google.com/docs/pricing
- Gemini Grounding with Google Search: https://aistudio.google.com/docs/google-search
- Gemini API Additional Terms of Service: https://aistudio.google.com/docs/terms
- AI SDK Google provider: https://ai-sdk.dev/providers/ai-sdk-providers/google-generative-ai
- LWIN: https://www.liv-ex.com/lwin/ and licence https://www.liv-ex.com/lwin-creative-commons-licence/
- Open Food Facts API: https://openfoodfacts.github.io/openfoodfacts-server/api/
- Secondary (used only where no primary page was reachable): https://apis.io/providers/vivino/, https://apis.io/providers/wine-searcher/, https://www.parse.bot/marketplace/45a5703b-2808-49ff-b11b-d7714c3b5dcd/vivino-com-api
