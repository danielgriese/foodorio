# Foodorio

A private, image-led recipe library for one Household. Members capture recipes
from recipe websites, Instagram, Cookidoo, photos of book or magazine pages,
and pasted text, or write their own. Each Capture is read into ingredients,
steps, times, and yield, reviewed as a Capture draft, and saved to the shared
Recipe library and Try queue. Members search and filter the library, cook from
a large-text cook mode, confirm Cookings, and judge Recipes (Favorite, Keep,
Discard).

Next.js 16 with embedded Payload 3 (Postgres), the AI SDK with Google Gemini
for model-assisted reading, and the Vercel Workflow SDK for the Capture pipeline.
Domain terms are defined in [CONTEXT.md](CONTEXT.md).

## Run it locally

1. Create a local Postgres database, for example `createdb foodorio`.
2. Copy `.env.example` to `.env`. Fill in the values (see the table below).
   Set `APP_ORIGIN` and `NEXT_PUBLIC_APP_URL` to the origin you will use,
   including the port.
3. Install dependencies: `npm install`.
4. Start the app on any port: `npx next dev -p 3100` (or `npm run dev` for port 3000).
   Outside production, Payload pushes the schema to the database on start.
5. Open `http://localhost:3100/admin` once and create the first operator user.
6. In a second terminal, seed the Household and the Ingredient catalog:

   ```bash
   npm run provision:trial      # trial Household (Alex, Sam) used by the tests
   npm run ingredients:sync     # loads the Ingredient catalog
   npm run grapes:sync          # loads the Grape catalog for Wines
   npm run ingredients:backfill # maps existing Recipe lines; safe to rerun
   npm run recipes:estimate     # optional: Estimates for stored Recipes (model calls)
   ```

7. Open a printed access URL. It signs that member in for 30 days.

### Demo Household (test data)

```bash
npm run seed:demo
```

The command resets the demo Household (`demo-household`) to the same state
every time. Use it for design sessions, screenshots, and manual tests.

- 50 complete Recipes in German, English and Italian, with photos.
- Two members: Lena (German interface) and Tom (English interface).
- Cookings, Favorites, Discarded Recipes, Cook-soon votes, a Meal plan and
  four folders. All dates count from the day of the seed.
- Access links: `/enter/demo-household-lena-local` and
  `/enter/demo-household-tom-local` on your `APP_ORIGIN`.

It needs only the database schema (start the dev server once). It loads the
Ingredient catalog itself, needs no operator, and makes no model calls. It
refuses a `DATABASE_URL` that is not on this machine, and leaves every other
Household alone.

The Recipe data is in `src/demo/demo-recipes.ts`. The photos are public
Media files of the production app, listed with a short description in
`src/demo/demo-images.ts`. Reuse that list for any new test data that needs
a dish photo. Recipes link the photos by `imageUrl`, so the seed uploads
nothing and needs no storage access.

### Your own Household

Members are managed in the app, on the **Household** screen. Any member can:

- **Add member**: enter a name (1 to 40 characters, at most 6 members). The
  app shows the new member's access link once, with Copy and Share. The member
  opens the link once on each device.
- **New access link** (member menu): the old link and that member's sessions
  stop working. A member who renews their own link stays signed in on the
  device in use.
- **Remove from Household** (member menu): ends the membership at once.
  Recipes and Cookings stay with the Household. A member cannot remove
  themself, so the last member always stays.

Foodorio never shows an existing link again. If a link is lost, create a new
one. The code is `src/household/household-members.ts`
([ADR-0006](docs/adr/0006-manage-members-in-the-app-with-one-time-access-links.md)).

`npm run provision:household` only bootstraps the Household
(`home-household`) from `HOUSEHOLD_MEMBERS` (1 to 6 comma-separated names) and
`HOUSEHOLD_ACCESS_SECRET`. A bootstrap member's access key is
`HMAC-SHA256(secret, "foodorio-member:" + slug(name))`
(`src/provisioning/member-access-key.ts`); `npm run access:links -- .env`
recomputes these bootstrap links. It is safe to rerun and never takes
anything away:

- A new name adds a member, unless a member of that name was removed before
  (add that member in the app).
- A name that leaves the list changes nothing. Remove members in the app.
- A new secret rotates only the links that are still derived from the secret,
  and signs those members out. A link created or renewed in the app stays.

It never creates the trial or isolation Households.

## Environment variables

| Name | Needed | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection URL. |
| `PAYLOAD_SECRET` | yes | Long random string. Signs sessions. |
| `APP_ORIGIN` | yes | Public origin, used in the printed access URLs. |
| `NEXT_PUBLIC_APP_URL` | yes | Same value as `APP_ORIGIN`. |
| `HOUSEHOLD_MEMBERS` | for `provision:household` | Comma-separated member display names, for example `Daniel,Anna`. |
| `HOUSEHOLD_ACCESS_SECRET` | for `provision:household` | Long random string (`openssl rand -hex 32`). Derives every member's access key. A credential. |
| `TRIAL_MEMBER_ALEX_ACCESS_KEY` | for `provision:trial` | Access key of the trial member Alex. A credential. |
| `TRIAL_MEMBER_SAM_ACCESS_KEY` | for `provision:trial` | Access key of the trial member Sam. A credential. |
| `BLOB_READ_WRITE_TOKEN` | production | Vercel Blob store for Media, used without the `GCS_*` values and as the fallback for files not yet copied (`npm run media:migrate-to-gcs`). Unset locally: Media is written to `media/`. |
| `DATABASE_URL_UNPOOLED` | production | Direct Neon URL for migrations. |
| `GCS_BUCKET` | production | Google Cloud Storage bucket for Stored videos and Media (wins over Blob). Unset locally: files go to `media/`. Set by `./scripts/set-gcs-env.sh <key-file.json>`; test with `npm run storage:check`. |
| `GCS_PROJECT_ID` | with `GCS_BUCKET` | Google Cloud project id. |
| `GCS_CLIENT_EMAIL` | with `GCS_BUCKET` | Service account email. |
| `GCS_PRIVATE_KEY` | with `GCS_BUCKET` | Service account private key (PEM, `\n` escapes allowed). A credential. |
| `VIDEO_DOWNLOADER_URL` | no | URL of the video download service (`https://foodorio-video-downloader-x74ph32sda-ey.a.run.app`), no path. Needs the `GCS_*` values: the service writes into that bucket, and `GCS_CLIENT_EMAIL` signs the ID token it requires. Unset: Foodorio uses only the direct video link, as before. Not a secret. |
| `GOOGLE_GENERATIVE_AI_API_KEY` | for full Capture | Gemini API key for every model call (see "Models" below). Use a paid-tier key only: on the free tier Google may use the content to improve its products. Unset: Instagram captions, photos, pasted text, and pages without recipe data fall back to basic page data, no Estimates are suggested, and no video is read. A credential. |
| `GEMINI_TEXT_MODEL`, `GEMINI_VISION_MODEL`, `GEMINI_ESTIMATES_MODEL`, `GEMINI_VIDEO_MODEL`, `GEMINI_VOICE_MODEL`, `GEMINI_TRANSLATION_MODEL`, `GEMINI_WINE_MODEL` | no | Override the model id for one kind of call. Default `gemini-3.5-flash-lite`; photos `gemini-4-hydrogen` (`src/extraction/models.ts`). |
| `DATABASE_POOL_MAX` | no | Maximum open Postgres connections per process. Default 10. The integration suite sets 3. |

## How Capture works

Every way in creates a Capture draft at once; a durable Workflow run
(`src/workflows/capture-extraction.ts`) reads it in the background:
fetch → adapter → cache the image → draft ready or failed.

| Source | How it is read |
| --- | --- |
| Recipe website | schema.org JSON-LD or Microdata; otherwise the model reads the page text. |
| Shared from the iPhone share sheet | The "Save to Foodorio" Shortcut posts the shared text to `POST /api/captures/share` with the member's share token; the link in it starts a Capture as in the Link tab. |
| Sites that block Foodorio (Chefkoch, Allrecipes, Serious Eats) | The "Save to Foodorio" bookmarklet (Household page) sends the page and its image from the member's own browser. |
| Instagram post or reel | The public embed caption, read by the model. A recipe link in the caption is followed. The post's video file is kept as a Stored video (see below). |
| Cookidoo | The public page: title, image, times, ingredients. The steps stay at Cookidoo ("Open in Cookidoo"). |
| Photos of pages | 1 to 8 page photos plus an optional dish photo, shrunk in the browser to fit one 4 MB upload. The vision model reads the pages only. The dish photo becomes the Recipe image; without one, the model suggests a page photo that shows the dish. In review the member can pick another photo, add a dish photo, or crop one. |
| Pasted text, Write a recipe | Pasted text is read by the model; a written recipe skips the draft. |

### Stored videos (Instagram)

The Household keeps the video file of a public Instagram post for its own
use. Foodorio plays it in its own player and a member can take a frame as
the Recipe image.

- **Where the file comes from**, in this order (`getSourceVideo` in
  `src/sources/source-video.ts`, one path for the Capture and "Get video"):
  1. **Direct:** the signed `video_url` in the public embed page that the
     Capture already reads, fetched with Foodorio's normal User-Agent. Free
     and fast. A carousel keeps its first video slide only.
  2. **The video download service**, only when the direct path has no video
     link. This is a Cloud Run service with yt-dlp
     (`danielgriese/foodorio-video-downloader`, contract in its
     `docs/INTEGRATION.md`). Foodorio sends it the page URL with a Google ID
     token; the service writes the MP4 into the same bucket
     (`videos/<32 hex>.mp4`) and answers with the key, bytes, and duration.
     Foodorio records that object as the Stored video without downloading
     it again. Client: `src/media/video-downloader.ts`, 130 s timeout, one
     retry after 30 s when the service is busy (HTTP 429), one log line per
     call. Off when `VIDEO_DOWNLOADER_URL` is unset.
  No login, cookies, or proxy on either path. A failed direct download does
  not fall back to the service.
- **Which pages go to the service:** exactly one function decides,
  `needsVideoDownloader` in `src/sources/source-video.ts`. Today it is an
  Instagram post whose embed gave no video link ("linkOnly", or unknown).
  yt-dlp supports many more sites. Later the service can serve other Sources
  too, for example recipe websites with an embedded video, YouTube, or
  TikTok: widen the service's allow-list and this one function, after a
  check of each site's terms and of the size and length limits. Nothing else
  in the client or the Capture assumes Instagram.
- **When:** an optional Workflow step after the image step. The direct path
  streams the MP4 into video storage, checks `video/mp4`, and stops at
  80 MB or 90 s. The service path waits up to 130 s (about 10 to 30 s,
  plus a cold start), so a "linkOnly" Capture becomes ready later. Neither
  fails the Capture. A Source that has a Stored video is never downloaded
  again.
- **Older Recipes:** "Get video" on the Recipe screen fetches the video once.
  With the service configured, it is offered for "linkOnly" Recipes too. A
  failure shows one short sentence per kind (login required, over 80 MB,
  over 6 minutes, post gone, service busy, other) and keeps "Watch on
  Instagram". The GraphQL route allows 300 s for it (`maxDuration`).
- **Player:** a native `<video playsinline controls>` on Recipe detail, Quick
  picks, and Capture review. Without a Stored video, Instagram's embed plays
  as before.
- **Which reels play:** reels with the creator's own audio play in the embed and can be stored. Reels with
  licensed music do not: the embed page has no video file, only a link, so Foodorio shows "Watch on Instagram" (`instagramPlayback` on the Source).
  With `VIDEO_DOWNLOADER_URL` set, the service gets their video; they then play in Foodorio's own player
  with "Use this frame". `instagramPlayback` stays "linkOnly", a fact about the embed.
- **Frame as image:** "Use this frame as Recipe image" draws the paused frame
  to a canvas, opens the crop step ("Full frame" preselected), and uploads it
  like a photo. It needs CORS on the video store; without it the button is
  hidden and the player says why.
- **Storage** (`src/media/video-storage.ts`): Google Cloud Storage when
  `GCS_BUCKET` and its credentials are set, else Vercel Blob, else
  `media/videos/` on local disk (served by `/videos/<name>` with Range
  support). Deleting a Recipe, Source, or Capture draft deletes its file.
- **Cost:** a 720p reel is about 15 MB per minute. 100 reels of 90 s are about
  2.3 GB.
- Later options, not built: server-side frames with ffmpeg, a model-picked
  cover.

### Models

Every model call goes to Google Gemini through the AI SDK Google provider
(`@ai-sdk/google`). One module names the models: `src/extraction/models.ts`.

| Kind of call | Used for | Variable |
| --- | --- | --- |
| text | Instagram captions, pages without recipe data, pasted text, the choice of the creator's recipe page | `GEMINI_TEXT_MODEL` |
| vision | Photos of printed pages | `GEMINI_VISION_MODEL` |
| estimates | Diets, course, cuisine, Occasion, tags, and Estimates for content read without the model; `npm run recipes:estimate` | `GEMINI_ESTIMATES_MODEL` |
| video | Read from video | `GEMINI_VIDEO_MODEL` |
| voice | Voice filter in the Recipe library | `GEMINI_VOICE_MODEL` |
| translation | Recipe translation after each save, and `npm run recipes:translate` | `GEMINI_TRANSLATION_MODEL` |
| wine | Wine Capture: the label read and the lookup of what the label does not say | `GEMINI_WINE_MODEL` |
| ingredients | Ingredient model pick for lines the alias mapping leaves unmapped (at Capture and "Suggest Ingredients") | `GEMINI_INGREDIENTS_MODEL` |

- **Default:** `gemini-3.5-flash-lite` for text, estimates, video, voice, translation and ingredients ($0.30
  input, $2.50 output per 1M tokens, paid tier, December 2026). Photos use
  `gemini-4-hydrogen` ($1.50 / $7.50): about 22 s and $0.03 a photo. In a
  test on one old printed page it read a small fraction right in 5 of 5
  runs, where `gemini-3.5-flash-lite` was wrong in 3 of 5.
- **Retries:** each call retries up to 3 times (Gemini answers 503 "high
  demand" in short spikes). A text or photo read that ends with no output
  runs once more.
- **Cost per Capture** (measured token counts, issue #60): a caption, page,
  or pasted text reads about 1,300-1,700 input and 1,000-1,700 output
  tokens, about $0.005. A photo page about 2,200 input and 1,300 output
  tokens, about $0.004. A page with recipe data needs only the estimates
  call, about 800 input and 200 output tokens, under $0.001. A video read
  adds about $0.007 to $0.02. So a Capture costs well under 1 cent, and
  about 2 cents with a long video.
- **Known limit:** on photos of small old print, the model misread "¼" as
  "¾" in some runs. Check amounts on photo Captures.

### Read from video

When the caption gives no ingredients or no steps, Foodorio reads the Recipe
from the Stored video with Gemini (picture, on-screen text, and sound in one
call). Code: `src/extraction/video-reader.ts` (model call, merge) and
`src/capture/capture-video-read.ts` (Capture step, Recipe action).

- **When it runs:** one function decides, `videoReadDecision` in
  `src/extraction/video-read-rule.ts`. All must hold: the key is set, the
  Source has a Stored video, the video is at most 3 minutes (an unknown
  duration counts as too long above 45 MB), the draft has no ingredients or
  no steps, and this Source was not read before (`videoReadAt`).
- **At Capture:** an optional Workflow step after the Stored video step and
  before the draft is ready. It never fails the Capture and is not retried.
  A failed call leaves the caption result and clears the read mark.
- **On an existing Recipe:** "Read from video" on Recipe detail starts a
  Capture of the Instagram post; its step reads the video into a review
  draft. The Recipe changes only when the member confirms the draft.
- **Merge:** the caption result wins. The video fills only what is missing:
  ingredients or steps when there are none, the title only when it is a
  placeholder, other values only when empty.
- **Marking:** extraction method `video-assisted` and the first review
  warning "Read from the video. Check amounts and steps …". An amount is
  kept only when the video says or shows it; an ingredient that is only
  seen gets no amount. Times and servings the video does not state are
  estimates, marked as usual.
- **Input:** the MP4 is uploaded through the Gemini Files API (2 GB per
  file, deleted by Google after 48 hours), because a URL input takes only
  15 MB. High media resolution, so overlay text is readable; at most the
  first 3 minutes are sent.
- **Cost** (calculated from published prices, not measured): about $0.007
  for a 30 s reel and $0.02 for a 3 minute reel with `gemini-3.5-flash-lite`.
- **Log:** one line per read: `[video-read] model=… seconds=… bytes=… ms=…
  result=found|nothingFound|failed inputTokens=… outputTokens=…`. No key, no
  content.

### Voice filter

The microphone button in the Recipe library sets filters from a spoken
sentence, in German or English: "Zeig mir indische Rezepte unter fünfzig
Minuten von Cookidoo". Code: `src/recipes/voice-filter.ts` (server),
`src/components/library/voice-filter-button.tsx` (button).

- **Flow:** tap to record, tap to stop (stops by itself after 15 s). The
  browser records with `MediaRecorder` (`audio/mp4` on iPhone). The
  `voiceFilter` mutation sends the audio and the current library URL query
  to one Gemini call with audio input and structured output. The answer is
  the new library URL query; the filter chips show it, and the heard
  sentence shows for a moment.
- **Only what exists:** the prompt lists the Household's values per filter
  kind (view, time limit, cuisine, course, Occasion, diet, Source kind,
  tag). Code drops any other value. Words that match no value, such as a
  dish name, become the search text. One function owns the mapping:
  `applyVoiceAnswer`; filter kinds are the entries of `VOICE_FACETS`.
- **Follow-up:** the call gets the active filters, so "only vegetarian",
  "remove Cookidoo" and "clear all" refine or reset them.
- **Guards:** members only; at most 600 KB of audio; 10 requests per member
  a minute (in memory, per server instance). Without
  `GOOGLE_GENERATIVE_AI_API_KEY` the button does not show.
- **Cost** (measured, `gemini-3.5-flash-lite`): about 650-710 input and
  80-130 output tokens, about $0.0005 and 1.1-1.5 s a request.
- **Log:** one line per call: `[voice-filter] model=… bytes=… ms=…
  result=applied|nothingUnderstood|failed dropped=… inputTokens=…
  outputTokens=…`. No audio, no heard text.

### Recipe translation

Foodorio translates every saved Recipe into every app language
(`APP_LANGUAGES` in `src/recipes/languages.ts`: German and English). Code:
`src/recipes/recipe-translation.ts`. The Recipe keeps its original text; the
translation is stored per Recipe and language (`recipe-translations`) and
every member of the Household sees it.

- **Automatic:** a confirmed Capture, a written Recipe and an edit each start
  a durable run (`src/recipes/automatic-translation.ts`,
  `src/workflows/recipe-translation.ts`), one model call per missing
  language. Recipe detail shows "Translating…" meanwhile. If a run fails, it
  offers "Translate to …".
- **Stored Recipes:** `RECIPES_TRANSLATE_LIMIT=50 npm run recipes:translate`
  translates Recipes saved before this was automatic (at most
  `RECIPES_TRANSLATE_LIMIT` Recipes per run, default 50). It is safe to
  rerun and runs only by hand.
- **Another language:** add its code to `APP_LANGUAGES`, create a migration
  (the code is a database enum), add the interface texts (`docs/i18n.md`),
  then run `npm run recipes:translate`.

- **Numbers never change.** The model translates the words; every number
  of a line must come back as written ("1,5" stays "1,5"). A line that lost
  or changed a number keeps the original line.
- **Unit words are translated** to the usual word of the target language:
  EL ↔ tbsp, TL ↔ tsp, Prise ↔ pinch, Stange ↔ stalk, cucchiai → EL,
  spicchi → Zehen, cup → "Tasse (cup)". The check accepts the unit as
  written or a known equivalent; the equivalence groups are built from the
  parser's unit table (`src/recipes/measure-hints.ts`). Symbols stay: g,
  kg, ml, l, oz, lb, fl oz, pint, quart, gallon, °C, °F.
- **Metric hints** are computed in code when the translation is shown,
  never by the model, and never stored: cup (240 ml, the US legal cup),
  fl oz, pint, quart and gallon get ml or l; oz and lb get g or kg; °F in
  steps gets °C. Volume stays volume and weight stays weight. Rounding:
  below 50 to 1, below 250 to 5, below 1000 to 10, from 1000 on in l or kg
  to 0.05; °C to 5. tbsp and tsp get no hint. A line that already holds a
  metric value of the same kind gets none. A line with a hint shows whole,
  so it does not scale with the servings.
- **Stale:** a translation is made again when the Recipe's text changed or
  the rules version (`TRANSLATION_VERSION`) went up since.
- **Titles in lists:** the Recipe field `translatedTitle` (virtual) holds
  the title of the stored, fresh translation into the signed-in member's
  language (`src/recipes/recipe-translated-titles.ts`). One query per
  request loads the titles. Library cards, Home, Quick picks, the Meal plan
  and search results show it (`src/components/list-title.ts`); library
  text search matches the original and the translated title.

### Share from iPhone (Apple Shortcut)

iOS Safari has no Web Share Target, so an Apple Shortcut sends shared links
([research](docs/research/share-to-foodorio.md), ticket #48).

1. On the **Household** screen, **Share from iPhone → Create share token**.
   The token shows once. **Replace token** ends the old one; **Remove token**
   ends it. Removing a member ends their token too.
2. Build the Shortcut with the steps at `/household/share-setup`.
3. The Shortcut posts `{"text": "<shared text>"}` to `/api/captures/share`
   with `Authorization: Bearer <token>` (or a `token` field in the body). JSON,
   form, and plain-text bodies work. The answer is JSON with a `message` for a
   notification: `started`, `already-saved`, or `already-in-progress`; 401 for
   a wrong or removed token, 422 without a link, 429 over 30 requests per
   token per minute (in memory, per server instance), 405 for GET.

Foodorio stores only the SHA-256 hash of a token (`share-tokens` collection,
`src/capture/share-tokens.ts`). The token cannot sign in or read Recipes. The
endpoint reads no cookies, sends no CORS headers, refuses a foreign `Origin`,
and never logs the token (`src/capture/share-endpoint.ts`).

On Recipe edit, "Take or choose a photo" (with a crop step) adds or replaces
the Recipe image at once, for example after cooking; "Remove image" clears it.

Partial content is kept: ingredients without steps (or steps without
ingredients) make a ready Capture draft with a warning that names what is
missing. A Capture with a Source link but no ingredients or steps can be
saved as a link-only Recipe after a warning; "Capture again" on the Recipe
reads the Source later. The rule lives in `src/recipes/recipe-savability.ts`.

The model also suggests diets, a course, a cuisine, an Occasion (Weekday,
Weekend, Dinner party), and up to 5 tags. When the Source does not state
servings, prep, cook, or total time, or difficulty, the model fills them with
a good-sense Estimate from the ingredients, amounts, and method. A value the
Source states always wins, and a Capture without ingredients or steps gets no
Estimates. The estimated fields are listed in `estimatedFields` on the draft
and the Recipe and shown with a quiet "~" or "estimated" marker; a member's
change removes a field from the list (`src/recipes/recipe-estimates.ts`).
Content read without the model (schema.org data, Cookidoo) gets one small
classification call that returns the same suggestions; there is no extra
call. Course, cuisine, and Occasion are preset lists in
`src/recipes/recipe-classification.ts`.

`RECIPES_ESTIMATE_LIMIT=50 npm run recipes:estimate` fills missing servings, times,
difficulty, and Occasion of stored Recipes with that classification call
(one call per Recipe, at most `RECIPES_ESTIMATE_LIMIT` per run, default 50). It is safe to rerun: it
skips Recipes that were checked already or have nothing missing, and never
changes a stored value. It runs only by hand; the Vercel build does not run it.

Ingredient lines keep their original wording. A deterministic German/English
parser (`src/recipes/ingredient-parser.ts`) splits quantity, unit, name, and
qualifiers, and `src/ingredients/` maps names to the Ingredient catalog.

Locally, Workflow state lives in `.workflow-data/` and Media in `media/`
(both gitignored). Media storage (`src/media/media-storage.ts`) is Google Cloud
Storage when the `GCS_*` values are set, else Vercel Blob, else local disk;
see `docs/deploy-private-release.md`, step 3b. Inspect runs with `npx workflow web`. New Source adapters go
in `src/extraction/adapters/` (see `src/extraction/types.ts`).

## Commands

```bash
npm run dev                  # dev server on port 3000
npm run typecheck
npx eslint src tests
npm run test:integration     # Vitest against scratch Postgres databases
npm run test:browser         # Playwright smoke journey (starts its own server on port 3000)
npm run build
npm run generate:graphql     # after schema or .graphql changes
npm run generate:types       # after collection changes
npm run migrate:create       # new Payload migration
npm run migrate              # apply migrations (production uses this, never push)
npm run migrate:status
npm run storage:check        # test the Google Cloud Storage bucket with the GCS_* values of .env
npm run media:migrate-to-gcs -- --dry-run   # copy Media files to the bucket (without --dry-run: copy)
```

## Deploy

See [docs/deploy-private-release.md](docs/deploy-private-release.md) (Vercel,
Neon, Blob, Workflow, migrations, seeding).
