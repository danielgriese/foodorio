# Ingredient mapping by meaning, and Recipes in German or English

_Researched 2026-12-13 for GitHub tickets danielgriese/foodorio#64 (map Ingredients by meaning) and #65 (show Recipes in German or English). Research only: no product code changed, no model calls, no database writes._

Markers: **[Code]** = read in this repo at commit `b0fe1fe`. **[DB]** = read-only query on the local database `foodorio_review`. **[Doc]** = read in an official source on 2026-12-13 (URL given). **[Not verified]** = no primary source, or needs a test in the first slice.

## Bottom line

1. **Mapping: do not start with vectors.** Add a model "second chance" step. The exact alias mapper runs first. For the lines it leaves unmapped, one model call gets the catalog (about 4,000 tokens, 398 Ingredients) and returns a catalog key or `null`. The result is a suggestion that a member confirms (ADR 0004). First slice needs no migration.
2. **Translation: own table, original kept, one language per member.** A new `recipe-translations` collection holds a translated copy per Recipe and language. The Recipe keeps its original wording. Do not use Payload localization.
3. **Order:** mapping slice first (small, fixes the observed failure), translation second (needs a migration). Only one branch at a time adds a migration; the Recipe folder migration goes first.
4. **Vectors pay off later**, for example at several thousand catalog names or for "find similar Recipes". Not for 398 Ingredients and two members.

## Part A. Facts from the code

### How Ingredients are modelled

- **Ingredient** [Code `src/collections/Ingredients.ts`]: a shared collection, not Household-owned. Operators write it, members read it. Fields: `key` (stable, unique), `labelDe`, `labelEn`, `category`, `aliases[]` (`language` is `de` or `en`, plus `text`), `externalReferences[]`, `mergedInto`. There is no Italian label and no third language option.
- **Catalog source** [Code `src/ingredients/catalog-data.ts`]: a versioned text seed (`CATALOG_VERSION = 3`), one line per Ingredient: `key | category | German names | English names`. `npm run ingredients:sync` upserts by key and only adds.
- **Catalog size** [DB, local `foodorio_review`, 2026-12-13]: 398 Ingredients, 0 merged, 2,138 alias rows (1,097 `de`, 1,041 `en`). The seed has 398 lines and 3,080 names. All catalog names are German or English.
- **Recipe ingredient** [Code `src/collections/fields/recipe-content-fields.ts`]: array rows on Recipes and Capture drafts with `original`, `quantity`, `quantityMax`, `unit`, `name`, `qualifiers`, `ingredient` (relationship) and `ingredientSource` (`auto` or `member`).
- **Language stored today:** none. No `language` field exists on Recipes, Sources or Source snapshots [Code: `Sources.ts`, `SourceSnapshots.ts`, `recipe-content-fields.ts`; `Households.ts` and `Users.ts` have no language field either]. The extraction prompts only say "copy faithfully in the source language; do not translate" and write warnings in English [Code `src/extraction/llm/index.ts` lines 209-211]. The photo prompt says the print "may be German or English" [Code `adapters/photo-pages.ts`]; the video prompt says the video "is usually in German or English" [Code `video-reader.ts`].
- **Original is already kept** for Captured Recipes: the Source snapshot stores the extracted content as JSON, unchanged [Code `SourceSnapshots.ts`, ADR 0001].

### How a Capture's lines are matched today

The function is `mapIngredientName(index, name)` in `src/ingredients/ingredient-mapping.ts`. It runs from `mapRecipeIngredientRows` in `src/ingredients/recipe-ingredient-mapping.ts`, which is a Recipes `beforeChange` hook (`mapIngredientsOnWrite`) and also the backfill (`npm run` script `backfill-recipe-ingredients.cli.ts`). The file header states the rule:

> "Only approved Ingredient aliases (and labels) match. Case, umlaut and diacritic variants are folded. Ingredient qualifiers that the parser left in the name ("fresh", "gehackte", "large") are stripped before a second lookup. An unknown or ambiguous name stays unmapped. There is no fuzzy or model-assisted guessing here."

In steps: fold the text (lowercase, ä to ae, ß to ss, diacritics off); look up exact, then loose (ue = u), then compact (no spaces); a name with "or / oder / / / & / und / and" maps only if the whole phrase is an alias; if no hit, drop words from a fixed German and English qualifier list and look up again. A name that hits two Ingredients stays unmapped. A member's choice (`ingredientSource = member`) is never overwritten.

The `name` comes from the extraction model's own split (`name`, `unit`, `qualifiers` in the schema) or, for lines that only carry `original`, from `parseIngredientLine` (`src/recipes/ingredient-parser.ts`), which knows German and English units only.

### What uses the match

- **Ingredient filters** (include / exclude) and the ingredient facet: `src/recipes/ingredient-filter.ts`, `recipe-library-search.ts`. An id term matches rows mapped to that Ingredient; free text matches `name`, `original` and the label.
- **Ingredient search and "Ingredients in your Recipes"** with Recipe counts: `src/ingredients/ingredient-queries.ts`.
- **Dish types and the "main Ingredient"**: `src/recipes/recipe-classification.ts` (`dishTypesFromIngredientKeys`) read the mapped keys.
- **Member correction:** `src/components/ingredient-mapping-panel.tsx` lets a member clear a mapping or pick another Ingredient for that line only.
- **Not built yet:** Pantry staples, Use-now ingredients, Missing ingredient, and the shopping list have no code in `src/` (PRODUCT.md lists them as defined but not shipped). The Meal plan (Planned Recipes) does not read Ingredients. **Diets are not derived from the mapping**: the model judges them from the raw lines (`dietConflicts` in `llm/index.ts`).
- So: a missed mapping today costs a filter hit and a dish type. It will cost much more once Pantry staples and the shopping list exist.

### Local data

[DB] `foodorio_review` holds 14 Recipes, all `link_only`. `recipes_ingredients` and `capture_drafts_ingredients` hold 0 rows, so the failing examples below come from running the real mapper on sample lines, not from stored data.

### Five lines that fail to match, and why

Run with the repo's own `parseIngredientLine`, the 398-entry catalog seed and `mapIngredientName` (read-only script, nothing stored). Result `null` means unmapped.

| # | Line | Parsed `name` | Result | Why |
| --- | --- | --- | --- | --- |
| 1 | `1 cipolla` | `cipolla` | null | No Italian alias exists. The catalog is German and English only. Same for `aglio`, `prezzemolo`, `burro`, `uova`, `basilico`, `sale`, `latte` (all null). |
| 2 | `2 spicchi d'aglio` | `spicchi d'aglio` | null | Two causes. The parser has no Italian unit ("spicchi"), so the unit stays in the name. And no Italian alias exists. |
| 3 | `3 cucchiai di olio extra vergine di oliva` | `cucchiai di olio extra vergine di oliva` | null | Parser has no unit "cucchiai". The catalog does have this food (`olive-oil`, aliases "extra virgin olive oil", "Olivenöl extra vergine"), but no Italian wording. |
| 4 | `200 g Guanciale` | `Guanciale` | null | Correct in part: the catalog has no `guanciale` (it has `pancetta`). A vector search would probably return `pancetta` here. ADR 0004 says distinct foods stay distinct, so a good system returns "no match". |
| 5 | `500 g passata di pomodoro` | `passata di pomodoro` | null | `passata` exists as an Ingredient, but the alias is `passata` only. The extra words "di pomodoro" block the exact lookup, and "di" is not in the qualifier list. |

Contrast: `Pecorino Romano`, `spaghetti`, `Parmigiano Reggiano`, `all-purpose flour`, `scallions`, `cilantro`, `Mehl Type 405`, `Bund Petersilie` all map. The mapper works for German and English. The owner's observation is a language gap, not a general weakness.

## Part B. Facts from primary sources

### pgvector on Neon

- Enable: `CREATE EXTENSION IF NOT EXISTS vector;` per database. The Neon page says it is "available on every Neon plan". [Doc: https://neon.com/docs/extensions/pgvector, 2026-12-13]
- Version: pgvector 0.8.7 on PG 14 to 19 [Doc: https://neon.com/docs/extensions/pg-extensions, 2026-12-13].
- Types and index limits: `vector` up to 2,000 dimensions for HNSW and IVFFlat; `halfvec` up to 4,000; `bit` up to 64,000. HNSW: `CREATE INDEX ON items USING hnsw (embedding vector_cosine_ops);` with `m = 16`, `ef_construction = 64` defaults; `hnsw.ef_search` default 40. IVFFlat needs data first (about rows/1000 lists). HNSW can be built on an empty table. [Doc: same Neon page]
- Free plan: 1 GB storage per project, 100 CU-hours per project per month, scale to zero after 5 minutes (cannot be turned off). The plans page does not mention extension limits; the extension page says all plans. [Doc: https://neon.com/docs/introduction/plans, 2026-12-13]
- pgvector itself: exact search is the default ("perfect recall"); an index is optional. `vector` max 16,000 dimensions in storage; cosine distance operator `<=>`. The README now shows v1.0.0. [Doc: https://github.com/pgvector/pgvector, 2026-12-13] Neon runs 0.8.7, so write nothing that needs 1.0 features.
- Project note: production migrations use `DATABASE_URL_UNPOOLED` (README line 83), the right connection for `CREATE EXTENSION`.

### pgvector in the local Docker Postgres

- `docker ps` shows one container, `core-local-stack-db-oc-tests`, image `pgvector/pgvector:pg17`, port 5432. Server 17.10.
- `select * from pg_available_extensions where name='vector'` returns `vector`, default version `0.8.2`, `installed_version` empty. So the extension is available but not installed in `foodorio_review`. A migration or test setup must run `CREATE EXTENSION vector`.
- [Not verified] This image is a shared local stack. Confirm with the owner that the project depends on this image, and where the team's docs name the Postgres image. `docs/agents/parallel-work.md` says "local Postgres (Docker)" but names no image.

### Payload 3.86 with `@payloadcms/db-postgres`, Drizzle, and a vector column

- **No first-class vector field** in Payload's field types [Doc: https://payloadcms.com/docs/database/postgres lists no vector type; the page says "Payload SQL doesn't support everything that Drizzle does"].
- Supported hooks [Doc: same page]: `beforeSchemaInit` adds tables "that Payload won't manage" (`pgTable`); `afterSchemaInit` with `extendTable` adds columns and indexes; `payload.db.drizzle` gives the Drizzle instance; helpers import from `@payloadcms/db-postgres/drizzle`. Schema added in hooks is left out of `generate:db-schema` unless added to `adapter.rawTables`.
- Drizzle ORM (installed 0.45.2) ships a `vector` column in `pg-core` [Code: `node_modules/drizzle-orm/pg-core/columns/vector_extension`]. Official guide: `vector('embedding', { dimensions: 1536 })`, `index(...).using('hnsw', table.embedding.op('vector_cosine_ops'))`, `cosineDistance(...)`; "Drizzle doesn't create the extension automatically", so add `CREATE EXTENSION vector;` in a migration. [Doc: https://orm.drizzle.team/docs/guides/vector-similarity-search, 2026-12-13]
- Payload migrations: `up({ db, payload, req })` with `db.execute(sql\`...\`)` from `@payloadcms/db-postgres`; Payload recommends running migrations in CI before the build [Doc: https://payloadcms.com/docs/database/migrations, 2026-12-13]. This repo's migrations already use that form [Code `src/migrations/20261213_185114_video_read_at.ts`]. This repo sets `push: process.env.NODE_ENV !== "production"` [Code `src/payload/database.ts`].
- **Cleanest supported workaround** (if vectors are ever built): a raw SQL migration that runs `CREATE EXTENSION IF NOT EXISTS vector` and creates `ingredient_embeddings(ingredient_id, source_text, model, dimensions, embedding vector(768))`; declare the same table in `beforeSchemaInit` with Drizzle `pgTable` so dev push does not treat it as foreign; query through `payload.db.drizzle`. **[Not verified]**: how dev push and `migrate:create` snapshots treat a table added in `beforeSchemaInit`, and whether dev push needs the extension installed first. Test both in the first slice before relying on this.

### Gemini embedding models through `@ai-sdk/google`

All from https://aistudio.google.com/docs/embeddings (redirected from ai.google.dev, 2026-12-13), https://aistudio.google.com/docs/models/gemini-embedding-2.md, the pricing page https://aistudio.google.com/docs/pricing, and https://ai-sdk.dev/providers/ai-sdk-providers/google-generative-ai (all 2026-12-13).

| Model id | Input | Default dims | Allowed dims | Token limit | Price (text, per 1M tokens) |
| --- | --- | --- | --- | --- | --- |
| `gemini-embedding-2` (stable) | text, image, video, audio, PDF | 3072 | 128 to 3072 (recommended 768, 1536, 3072) | 8,192 | $0.20 standard, $0.10 batch; free tier on standard |
| `gemini-embedding-001` | text only | 3072 | 128 to 3072 | 2,048 | $0.15 standard, $0.075 batch; free tier on standard |
| `gemini-embedding-2-preview` | multimodal | 3072 | custom | - | not priced on the pages read |

- **Multilingual:** the embeddings guide says `gemini-embedding-2` supports "over 100 languages". The model page gives no language list and no benchmark. `gemini-embedding-001` has no multilingual claim on the page. So there is **no published quality number for Italian or for short food words**; a test on the Household's own lines is the only evidence.
- **Task types:** `gemini-embedding-001` takes `taskType`: `SEMANTIC_SIMILARITY`, `CLASSIFICATION`, `CLUSTERING`, `RETRIEVAL_DOCUMENT`, `RETRIEVAL_QUERY`, `CODE_RETRIEVAL_QUERY`, `QUESTION_ANSWERING`, `FACT_VERIFICATION`. `gemini-embedding-2` takes no `task_type`; you put a text prefix such as `task: search result | query:` instead. The AI SDK page still lists `taskType` as an option and `outputDimensionality` ("Excess values are truncated from the end").
- **Normalization:** `gemini-embedding-2` normalizes truncated dimensions itself; `gemini-embedding-001` does not (normalize yourself unless 3072).
- The two embedding spaces are incompatible; a model change means re-embedding everything.
- **SDK call:** `google.embedding('gemini-embedding-2')` with `embed({ model, value })` and `embedMany({ model, values })`. A single value uses `:embedContent`, many values use `:batchEmbedContents`. Repo versions: `ai` ^7.1.5, `@ai-sdk/google` ^4.0.139 [Code `package.json`].
- **Translation models in the SDK are speech only** (`gemini-3.5-live-translate-preview`, `streamSpeechTranslation`). Text translation uses a normal text model with `generateText` / structured output, the same call shape as today's extraction. `src/extraction/models.ts` already names the text model (`gemini-3.5-flash-lite`, $0.30 in / $2.50 out per 1M tokens, confirmed on the pricing page today).

### Payload localization versus own fields

[Doc: https://payloadcms.com/docs/configuration/localization, 2026-12-13]

- Enable with a `localization` config (`locales`, `defaultLocale`). Set `localized: true` per field. "The `title` field will now be saved in the database as an object of all locales instead of a single string." In Postgres the adapter builds a separate `<table><localesSuffix>` table per localized collection [Code `node_modules/@payloadcms/drizzle/dist/schema/build.js` line 93, `localesSuffix`].
- `fallback` defaults to `true`: a missing value returns the default locale's value. Locale selection is `?locale=` (REST), `locale` / `fallbackLocale` args (GraphQL, local API); `locale: 'all'` returns every locale.
- `array` fields can be localized. Changing a field to or from `localized: true` changes its data structure; the page warns "existing data for this field will be lost", so it needs a data migration.
- The page does not document `where` queries on localized fields; **[Not verified]** how this repo's custom GraphQL queries and `recipe-library-search.ts` behave.

Fit for Foodorio: Payload localization models one document in several UI locales with one default. A Recipe here has one original language that differs per Recipe, and rows carry non-text data (quantity, unit, mapped Ingredient) that must not be duplicated. Localizing `ingredients` would copy those rows per locale and split mapping state. It would also touch every GraphQL query the client uses. An own table avoids all of that.

## Part C. Designs

### C1. Ingredient mapping

| Option | What it is | Cost per Capture / one-off | Effort | Risk | Migration |
| --- | --- | --- | --- | --- | --- |
| 1. Embeddings + pgvector | Embed catalog names and Recipe ingredient names; nearest neighbour above a threshold | Catalog: about 3,080 names, about 12k tokens (estimate) = about $0.002 once. Per Capture: about 120 tokens, under $0.0001 | Largest: extension, table, schema hook, Drizzle query, threshold tests, re-embed on catalog change. About 3 to 5 days | Blurs distinct foods (guanciale to pancetta, butter to margarine) against ADR 0004; threshold has no published Italian number; a new dependency on dev, test and Neon | Yes: `CREATE EXTENSION` plus a table, and the Payload schema hook (unverified) |
| 2. Canonical name | The model also returns `canonicalName` in English; the exact mapper runs on it | About +150 to +250 output tokens, about $0.0005 to $0.0006 | About 1 day. Only works where a model reads the text | Adapters without a model (JSON-LD, microdata) need an extra small call; the model may paraphrase, which then stays unmapped (safe) | A column on two array tables (one migration) or none if it is not stored |
| 3. Model picks from the catalog | After the exact mapper, one call with unmapped names plus the catalog returns a key or `null` | About 4,000 input tokens for the catalog (13,130 characters for `key: English / German`, token count estimated), about $0.0012 at $0.30 per 1M, only when lines are unmapped | About 1 to 2 days | The model may force the nearest food (needs "null if the catalog has no such food" and key validation); the prompt grows with the catalog | None for suggestions that members confirm; a new enum value (`model`) in `ingredientSource` if results are stored (one migration) |

**Honest sizing.** For 398 Ingredients, two members and tens of Captures a month, options 2 and 3 are enough, and option 3 handles every adapter and any language the model reads. Vectors do not make the catalog smarter: they only return the nearest name, even when the food is not in the catalog. Vectors start to pay off at several thousand catalog names (the prompt then reaches tens of thousands of tokens), when many lines per day need a cheap lookup, or for a different feature such as "Recipes like this one". [Not verified] The thresholds below need a labelled test set; no source gives a number.

**Recommendation: option 3, as a second chance after the exact mapper.**

1. Exact mapper first (free, deterministic). Keep it as is.
2. For unmapped rows only, send their `name` values (plus the catalog key list with English and German label) in one structured call; the answer is `{ name, key | null }`, validated against the catalog. Say "null when the catalog has no such food; a close relative is not a match".
3. Show the answer as a suggestion in the Capture review; the member confirms with one tap. A confirmed line uses the existing `member` source. This follows ADR 0004 ("uncertain model or vector candidates remain subject to confirmation").
4. Below confidence (the model says `null`): the line stays unmapped, as today. The catalog never grows from Household activity (CONTEXT.md). Collect unmapped names for the operator.
5. Correction: unchanged, `IngredientMappingPanel`.

**First small slice (no migration, about 1 day):** a server function `suggestIngredientMappings(names)` and a "Suggest Ingredients" button in the mapping panel. It does not store anything. Accepting a suggestion uses the existing member path. Test with the five lines above: expect cipolla to onion, aglio to garlic, olio extra vergine to olive-oil, passata di pomodoro to passata, guanciale to null.

**Later slices:** run it automatically when the Capture draft is created and store the suggestion (needs the enum migration); then backfill existing Recipes with the existing `backfill` script plus the model step (14 local Recipes have 0 ingredient rows; production counts unknown). Add Italian aliases to the seed for the common words (cheap, deterministic, no model). Re-test vectors only if the catalog passes about 2,000 Ingredients.

**If the owner still wants vectors (option 1), the design is:**
- *When to embed:* the catalog at `ingredients:sync` time (one row per label and alias, skipped when `source_text` and `model` are unchanged); the Recipe `name` at Capture draft creation, not the full line. Embed the `name` only, without quantity or qualifiers.
- *Model:* `gemini-embedding-2`, `outputDimensionality: 768` (halves storage versus 1,536; the model normalizes), cosine distance. A 3,080-row table needs no index; exact scan is the default and fast. Add HNSW only past tens of thousands of rows.
- *Threshold:* two values, set from a labelled sample of real lines: above `high` and a margin over the second Ingredient, store as a suggestion; between `low` and `high`, show as a weaker suggestion; below `low`, unmapped. Never write `auto` from a vector alone.
- *Correction and backfill:* same panel; backfill by re-embedding names (about $0.002) and running the same pass over existing Recipes.

### C2. Translation

| Option | What it is | Cost | Effort | Risk | Migration |
| --- | --- | --- | --- | --- | --- |
| A. Own table, translate on demand and store | A `recipe-translations` collection per Recipe and language; made when a member asks or first views; original untouched | About $0.004 per Recipe (see below), only for translated Recipes | About 2 to 3 days | First-view wait (not measured; a flash-lite text call is a few seconds, the photo call with the bigger model is about 22 s per README); stale copy after an edit (use a content hash) | Yes: one new collection |
| B. Own table, translate at Capture and store | Same table, filled by a workflow step after extraction when the language differs from the display language | Same per Recipe, paid for every non-matching Capture | About 3 to 4 days (pipeline step, language detection, review UI) | Slower Capture; translations nobody reads | Yes: same table, plus a `language` field on Recipes |
| C. Payload localization | `localized: true` on title, description, ingredients, steps | Same per Recipe | About 4 to 6 days | Data migration of existing text; array rows duplicated per locale; every GraphQL query changes; default locale is wrong for non-German originals | Yes, large |
| D. Replace the text at Capture | Translate into German and store that as the Recipe; the original stays only in the Source snapshot | Same per Recipe | About 1 day | Breaks the CONTEXT.md rule that a Recipe ingredient "preserves its original wording"; one member cannot read in English; silent translation errors replace the text | None |

**Recommendation: option A first, then B.** The Recipe keeps its original text always (and the Source snapshot keeps the extracted data). The translation is a derived copy that a member can re-make.

- **Table shape:** `recipe-translations`: `recipe` (relationship), `household` (same isolation as other Household collections, ADR 0002), `language` (`de` or `en`), `title`, `description`, `ingredients[]` (`text`, aligned by position with the Recipe row, plus `heading`), `steps[]` (`text`, `heading`), `sourceHash` (hash of the original title, ingredients, steps), `model`, `translatedAt`. Quantities, mapping and `ingredient` relationship stay on the Recipe row. Stale when `sourceHash` differs from the current Recipe.
- **Original language:** add one field `language` to Recipes (the model returns it in the extraction schema, one enum value; existing Recipes stay null and the model detects it at translation time). It lets Foodorio skip translation of a German Recipe for a German reader and label "Translated from Italian".
- **Where the display language lives:** per member (a `displayLanguage` field on the user: `de` or `en`, default `de`). Household level is too coarse if the two members differ; per Recipe is already covered by the Recipe's original language plus a language switch on the Recipe screen.
- **Units:** leave quantities and units untouched in the translation (the prompt says: translate words, never numbers). Reason: the repo already documents a misread "¼" as "¾" on photos; a model that converts units adds a second error source. A later, deterministic hint in code (cups to ml, ounces to g for water-like items only; never convert flour cups to grams) can show "≈ 240 ml" beside the original. Owner decision below.
- **Capture review and editing:** the review stays in the original language, because that is what the Recipe holds. After confirm, the Recipe screen shows the translation with an "Original" toggle and "Translate again". Edits go to the original Recipe; the translation becomes stale and re-translates on request. Editing the translation text directly is out of the first slice. If members want German as the lasting text, add "Use this translation as the Recipe" later (that is option D, by choice).
- **Translation and mapping together:** map on the original line (exact mapper, then the model step from C1); the Ingredient is a catalog key with `labelDe` and `labelEn`. Show the line text in the display language from the translation, and show the Ingredient label (filters, facets) from the catalog label in the display language. No dependency between the two jobs, except that a translated line could be mapped as a fallback: a German translation of "cipolla" is "Zwiebel", which the exact mapper already knows. A later single model call may return translation and catalog key together. A third language (Italian display) needs a third label per Ingredient; `labelDe` / `labelEn` columns do not scale, so plan an `labels[]` array first.
- **Cost per Recipe** [README lines 183-196; prices confirmed on the pricing page 2026-12-13]: a text Capture reads about 1,300 to 1,700 input and 1,000 to 1,700 output tokens. A translation of the same text is about 1,500 in (title, ingredients, steps plus rules) and about 1,500 out. At `gemini-3.5-flash-lite` ($0.30 / $2.50 per 1M): 1,500 × 0.30 / 1e6 + 1,500 × 2.5 / 1e6 = $0.00045 + $0.00375, about $0.004 per Recipe. So 1,000 Recipes are about $4 (about $2 with the Batch tier at half price). The README's measured Capture cost is about $0.005, consistent with this. Thinking tokens count as output, so measure on real Recipes in the first slice.
- **Backfill:** no automatic backfill. Translate on first request. A one-off script can fill all Recipes for a language when wanted; the 14 local Recipes are link-only and have nothing to translate.

**First small slice (about 1 day plus the migration):** the `recipe-translations` collection, a server action that translates one Recipe into the member's display language with `generateText` and a structured schema (title, ingredient lines, steps in the same order and count; validate counts), and a "Show in German" button with an "Original" toggle on the Recipe screen. No language field, no pipeline change.

### Order to build

1. **Now: Recipe folders migration** (another session). Only one branch at a time adds a migration; the next branch merges `origin/main` first and creates its migration after that one (`docs/agents/parallel-work.md`).
2. **Mapping slice 1** (suggestions, no migration). It can start now, in parallel, because it adds no migration. It fixes the observed Italian failure.
3. **Translation slice 1** (`recipe-translations` collection plus the member language field). This is the next migration, after the Recipe folders one merges.
4. **Mapping slice 2** (auto-run at Capture, `model` enum value) and **translation slice 2** (translate in the Capture workflow, Recipe `language` field). Batch their schema changes into one migration if both are ready together.
5. **Vectors:** only when a measured reason exists (catalog over about 2,000 Ingredients, or a "similar Recipes" feature).

### Owner decisions

1. **Is a model suggestion that the member confirms enough for Italian lines, or should lines map automatically?** Recommended: suggestion only. ADR 0004 and the Household's trust in filters favour a wrong mapping that never happens over a missing one.
2. **Do we keep the catalog German and English only, with Italian words added as aliases when needed?** Recommended: yes for now. A third display language needs a label model change first.
3. **Where does the display language live?** Recommended: per member, default German.
4. **Translate on request first, or at every Capture?** Recommended: on request first (no pipeline change, no waste), then at Capture only when the Recipe language differs from the member's display language.
5. **Units: untouched, or a derived metric hint?** Recommended: untouched now; a deterministic hint for volume (cups to ml) later, never weight conversions.
6. **Can a member edit a translation?** Recommended: not in the first slice; they edit the original and re-translate. Revisit "use translation as the Recipe".
7. **Are unmapped names reported to the operator?** Recommended: yes, as a log line with the name and count (no Household content beyond the word), so the owner adds aliases.
8. **Do we confirm the local Postgres image, `pgvector/pgvector:pg17`, as the project's image?** Recommended: yes, so vectors stay possible. No action until option 1 is chosen.

## Sources

- Neon pgvector: https://neon.com/docs/extensions/pgvector (2026-12-13)
- Neon extension versions: https://neon.com/docs/extensions/pg-extensions (2026-12-13)
- Neon plans: https://neon.com/docs/introduction/plans (2026-12-13)
- pgvector README: https://github.com/pgvector/pgvector (2026-12-13)
- Payload Postgres adapter: https://payloadcms.com/docs/database/postgres (2026-12-13)
- Payload migrations: https://payloadcms.com/docs/database/migrations (2026-12-13)
- Payload localization: https://payloadcms.com/docs/configuration/localization (2026-12-13)
- Drizzle vector guide: https://orm.drizzle.team/docs/guides/vector-similarity-search (2026-12-13)
- Gemini embeddings: https://aistudio.google.com/docs/embeddings and https://aistudio.google.com/docs/models/gemini-embedding-2.md (2026-12-13; `ai.google.dev` redirects here)
- Gemini pricing: https://aistudio.google.com/docs/pricing (2026-12-13)
- AI SDK Google provider: https://ai-sdk.dev/providers/ai-sdk-providers/google-generative-ai (2026-12-13)
- Repo: `src/ingredients/ingredient-mapping.ts`, `src/ingredients/recipe-ingredient-mapping.ts`, `src/collections/Ingredients.ts`, `src/collections/fields/recipe-content-fields.ts`, `src/extraction/llm/index.ts`, `src/extraction/models.ts`, `docs/adr/0004-own-canonical-ingredient-identities.md`, `README.md`, `docs/agents/parallel-work.md`.
