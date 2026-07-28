# Instagram recipe capture feasibility

_Researched 2026-07-28 for “Establish Instagram recipe capture feasibility.” This is a product and technical assessment, not legal advice._

## Decision

Foodorio can reliably accept an Instagram permalink and show the corresponding public post or Reel as a live Instagram-hosted embed. It cannot rely on a first-party interface to turn an arbitrary shared Instagram post into structured recipe data, nor should it download or archive the post's video, images, caption, or derived recipe without separate permission from the content owner.

The first-release contract should therefore be:

1. Store the canonical Instagram permalink and Foodorio-owned household data (who added it, when, household notes, queue state, and any recipe fields the household enters or confirms).
2. Render a live Instagram embed when Meta can still serve the public source.
3. Treat extraction as unavailable, not as an exceptional import failure. Ask the household member to add or paste the useful recipe details, then keep those confirmed fields independently of the embed.
4. If the post is private, deleted, age-restricted, unsupported, or temporarily unavailable, retain a source-link card and the household's data and offer “Open in Instagram” plus manual completion.
5. Do not scrape Instagram pages/private endpoints, automate a logged-in consumer account, or download/rehost Instagram media. A separately uploaded file or text can be processed only when the household member confirms they have the right to use it.

This makes Instagram a **source reference and optional preview**, not Foodorio's recipe system of record.

## What the current first-party interfaces provide

### Public embeds

Meta's current official WordPress plugin, published by Facebook, documents a tokenless Instagram oEmbed interface. It supports public post URLs (`/p/…`), Reel URLs (`/reel/…`), and profile URLs; Stories are unsupported. The plugin calls `https://graph.facebook.com/v25.0/instagram_oembed` and loads Instagram's `embed.js` to render the returned HTML. It explicitly says no developer account, access token, or API key is required. [Meta Embeds plugin](https://wordpress.org/plugins/meta-embeds/)

A live check on 2026-07-28 against the documented endpoint and a public post returned:

- `version`, `provider_name`, `provider_url`, `type`, `width`, and `html`;
- no structured caption, recipe text, author name, media URL, or thumbnail URL;
- embed HTML that points back to the original permalink and loads Instagram's rendering script;
- `Cache-Control: private, no-cache, no-store, must-revalidate`.

Reproduction:

```sh
curl 'https://graph.facebook.com/v25.0/instagram_oembed?url=https%3A%2F%2Fwww.instagram.com%2Fp%2FCQG4gZxMzzO%2F'
```

The rendered embed may visually contain the creator, caption, images, or video, but those remain inside Instagram's presentation. The response is not a structured recipe-extraction interface. Given the response's cache headers, Foodorio should store the source permalink, not persist the oEmbed response or treat its HTML as durable content.

Embedding also causes the client to load Instagram code. Meta's plugin notes that frontend rendering is subject to Meta's Privacy Policy, so Foodorio should not silently load the embed in privacy-sensitive contexts; a preview action or clear disclosure is appropriate. [Meta Embeds plugin, Privacy](https://wordpress.org/plugins/meta-embeds/)

### Instagram APIs

Meta's official Instagram API collection describes the API as a way for professional accounts—Businesses and Creators—to manage their presence. With Facebook Login it can retrieve and publish the authenticated professional account's media, find mentions and hashtagged media, and obtain limited metadata about other professional accounts. It expressly cannot access Instagram consumer accounts, and it requires a Meta app, access tokens, permissions, and a Facebook Page linked to the professional account. [Meta's official Instagram API collection](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api)

The Instagram Login variant is likewise for professional accounts and requires Instagram business permissions and access tokens. Even its messaging flow only reports the URL when a person shares another post with the professional account; it does not return the shared post's caption or media. [Meta's official Instagram API collection](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api)

Consequently, asking Foodorio households to authenticate Instagram would not unlock dependable extraction from arbitrary public recipe links. It would add professional-account requirements and permission lifecycle complexity while still excluding ordinary consumer accounts and many source posts.

## Terms and storage boundary

Instagram's Terms of Use prohibit accessing or collecting information in an automated way without express permission, including while logged in. [Instagram Terms of Use](https://help.instagram.com/581066165581870)

Meta's Developer Policies add two directly relevant constraints:

- use of Instagram photos and videos must respect restrictions imposed by their owners; and
- the Instagram Platform must not be used simply to display, import, or back up user content without Meta's prior permission.

[Meta Developer Policies, “Instagram Platform”](https://developers.facebook.com/devpolicy/?locale=en_US)

Meta's Platform Terms also limit Platform Data processing to purposes permitted in the Developer Docs and require deletion when retention is no longer necessary or when Meta or the person requests it. [Meta Platform Terms](https://developers.facebook.com/terms/?locale=en_US)

The safe interpretation is narrow:

- a pasted URL does not grant Foodorio a license to copy the creator's media or caption;
- the documented oEmbed path authorizes an Instagram-hosted presentation, not recipe extraction or media archiving;
- an undocumented scraper, unofficial “download” endpoint, headless browser, or logged-in session automation would be both brittle and outside the permission Foodorio can rely on;
- downloading a Reel in the background should be excluded unless Foodorio later establishes an explicit owner-authorized upload/licensing flow independent of Instagram capture.

## Authentication, review, rate, and availability implications

| Path | Authentication / review | Useful result | Reliability boundary |
| --- | --- | --- | --- |
| Current tokenless oEmbed | No Meta developer account, token, API key, or app review is required by Meta's current official plugin | Instagram-hosted rich embed for a public post or Reel | Not structured extraction; Stories unsupported; source can disappear or become private; no durable availability promise |
| Instagram API | Meta app, access token, permissions, and a professional account; Facebook Login also requires a linked Page | Management of an authorized professional presence and limited discovery features | Does not provide arbitrary consumer-post capture and is not worth requiring for Foodorio's household flow |
| Scraping / downloader | No legitimate first-party authorization merely because a URL is public | Potentially caption/media until Instagram changes markup or blocks access | Prohibited/unreliable basis for the product; do not ship |

Meta's current official embed material does not publish a service-level guarantee or a rate allowance that Foodorio can build around. The endpoint can rate-limit, reject, or lose a source independently of Foodorio. The importer should therefore be asynchronous and retryable, but a preview failure must never block creation of the queued source card.

## Suggested acceptance behavior

On paste or OS share:

1. Recognize and normalize supported Instagram post/Reel URLs, preserving the original URL for audit and deep linking.
2. Create the Try Queue item immediately with `source = instagram`, capture attribution, and a visible “Recipe details needed” status.
3. Attempt the live embed as optional presentation.
4. Prompt for a household title and one of:
   - paste recipe text;
   - enter ingredients and steps manually;
   - keep as inspiration-only for later completion.
5. Store only household-entered or household-confirmed structured recipe data alongside the permalink.
6. If the embed stops working, keep the queue item and household recipe data; show the unavailable source state without deleting the recipe.

Later OCR, transcription, or AI parsing should operate on text/media the household member is authorized to provide, and its output should require confirmation before becoming the household recipe.

## Product consequences

- Instagram capture is feasible for the core **capture → Try Queue** transition even without extraction.
- “Paste a Reel and get a complete recipe automatically” is not a dependable first-release promise.
- Offline Instagram media playback and background video downloads are out of scope for the permissive integration.
- The recipe model must distinguish immutable source identity from editable, household-owned recipe fields.
- Source availability and recipe completeness are separate states: an unavailable embed must not erase a usable recipe, and an available embed does not imply a complete recipe.
