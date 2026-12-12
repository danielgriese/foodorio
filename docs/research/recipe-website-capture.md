# Recipe-website capture feasibility

Research date: 2026-07-28  
Decision ticket: [Establish recipe-website capture feasibility](https://github.com/danielgriese/foodorio/issues/3)

## Answer

Foodorio can make public recipe websites a high-success **best-effort import**, but it cannot promise complete, source-independent extraction from every public page.

The strongest path is standards-first: extract every Schema.org `Recipe` node from JSON-LD, then Microdata and RDFa. This can yield the recipe name, images, author, description, ingredients, ordered or sectioned instructions, yield, time, cuisine, category, nutrition, ratings, and video. Schema.org deliberately allows several representations, however, and publishers are not required to provide any of them. Markup may also be incomplete, inconsistent with the visible page, malformed, injected only after JavaScript runs, or describe several recipes.

Foodorio should therefore distinguish:

- a **ready recipe**, which has enough trusted content to cook;
- a **recipe needing review**, where extraction is incomplete or ambiguous; and
- a **saved source**, where only link-preview metadata was available.

All three may enter the Try Queue, because saving expresses household intent. Only the first should be presented as ready to cook without confirmation.

For a product intended to become a commercial SaaS, the defensible default is to retain normalized recipe facts plus provenance, not a permanent mirror of the article, prose, or images. Exact storage and redistribution rights depend on source terms, licences, applicable national law, and the content itself; this report is product guidance, not legal advice.

## What the standards make extractable

### First choice: Schema.org `Recipe`

The W3C JSON-LD Recommendation defines how JSON-LD is embedded in HTML using `script[type="application/ld+json"]`. It also says that processors should process all such scripts rather than assuming the first block is the relevant one ([JSON-LD 1.1, §7](https://www.w3.org/TR/json-ld11/#embedding-json-ld-in-html-documents)).

Schema.org's [`Recipe`](https://schema.org/Recipe) vocabulary supports:

- identity and presentation: `name`, `description`, `image`, `author`, `datePublished`;
- cooking content: `recipeIngredient`, `recipeInstructions`, `recipeYield`;
- planning data: `prepTime`, `cookTime`, `totalTime`;
- discovery data: `recipeCategory`, `recipeCuisine`, `keywords`, `suitableForDiet`;
- optional enrichment: `nutrition`, ratings, and video.

Ingredients are not guaranteed to be normalized. Schema.org permits free text, `PropertyValue`, or a list. Instructions may be one text block, an ordered list of `HowToStep`, nested `HowToSection` groups, or another creative work. Foodorio must preserve the source order and raw text before attempting ingredient-name, quantity, or unit normalization.

Google recommends JSON-LD but also supports Microdata and RDFa ([supported structured-data formats](https://developers.google.com/search/docs/appearance/structured-data/sd-policies#format)). Its current recipe documentation shows the practical publisher convention: `HowToStep` for ordered steps and `HowToSection` only when grouping is needed ([recipe instructions](https://developers.google.com/search/docs/appearance/structured-data/recipe#recipe-instructions)).

Google currently requires only `name` and `image` for recipe rich-result eligibility, while ingredients and instructions are recommended properties ([Recipe property definitions](https://developers.google.com/search/docs/appearance/structured-data/recipe#recipe-properties)). Passing a search-engine validator is therefore **not** evidence that a recipe is cookable.

### Metadata fallback

When no usable `Recipe` node exists, Foodorio can still make a stable saved-source card from:

- the resolved URL and a declared `rel="canonical"` URL;
- Open Graph `og:title`, `og:image`, `og:url`, and `og:type`;
- the HTML title, description, and site identity.

The Open Graph protocol defines title, type, image, and canonical object URL as its four basic properties ([Open Graph basic metadata](https://ogp.me/#metadata)). A publisher's canonical annotation is useful for deduplication but remains a hint rather than an authoritative identity guarantee ([Google's canonical URL guidance](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)).

This metadata cannot establish that the page contains a recipe, and it does not provide ingredients or cooking steps. It is adequate for a saved source, not a ready recipe.

### Unstructured-page fallback

A generic article-content extractor can isolate likely main content from navigation and advertising. Ingredient headings, list structure, numbered steps, and nearby quantity/unit patterns can then produce suggestions. This is heuristic interpretation, not a standards-backed import.

Use it only as an assisted review path:

1. suggest a title, ingredient lines, steps, and image;
2. show the extracted result before treating it as cookable;
3. let a household member correct, paste, or enter missing content;
4. retain field-level provenance and confidence.

Do not silently treat an article summary generated by a language model or DOM heuristic as source truth. For the first release, manual completion is a better failure mode than confidently corrupted quantities or instructions.

### JavaScript-rendered and inaccessible pages

Some sites inject structured data after JavaScript runs; Google explicitly documents dynamically generated JSON-LD in the rendered DOM ([JavaScript-generated structured data](https://developers.google.com/search/docs/appearance/structured-data/generate-structured-data-with-javascript)). A plain HTTP fetch will miss these pages. A bounded rendered-page retry can improve capture, but it adds cost and abuse/security surface and still does not defeat login walls, bot challenges, or removed content.

Recommended acquisition order:

1. bounded server-side HTTP fetch;
2. parse JSON-LD, Microdata, and RDFa;
3. only if needed, bounded rendered-page retry for an otherwise public page;
4. metadata card plus assisted/manual completion;
5. never bypass authentication, paywalls, anti-bot controls, or technical protection.

## Quality model

### Minimum status rules

**Ready recipe**

- exactly one credible recipe candidate has been selected;
- non-placeholder dish name;
- at least one non-empty ingredient line;
- at least one intelligible instruction or ordered step;
- source URL and source identity retained;
- extraction has no blocking ambiguity or parse error.

Image, yield, and times improve planning and browsing but are not required to cook. Conversely, Google's `name` plus `image` rich-result minimum is insufficient for Foodorio.

**Needs review**

- a `Recipe` candidate exists but ingredients or instructions are missing;
- multiple plausible recipe candidates cannot be selected safely;
- malformed or unusually shaped structured data was partially recovered;
- visible-page text and structured data materially disagree;
- only heuristic ingredient or step extraction succeeded.

**Saved source**

- only title/link/image/description metadata exists; or
- access is blocked, requires login, or the page is unavailable.

### Candidate and confidence signals

Positive signals:

- explicit `@type: Recipe`;
- ingredients and instructions both present;
- structured data corresponds to the page's visible main content;
- author/publisher and canonical URL are coherent;
- ordered steps or sections parse without loss;
- yield and times use plausible values;
- image represents the finished dish;
- fields are internally consistent.

Warnings:

- recipe appears only in generic `Article` metadata;
- several unrelated `Recipe` nodes;
- empty, advertisement-like, or placeholder values;
- ingredients embedded in prose or instructions containing site chrome;
- structured data hidden from or contradictory to the visible page;
- suspiciously stale or invalid URLs;
- machine-generated normalization that changes a quantity, unit, temperature, time, or sequence.

Google's own quality rules reinforce the correspondence test: structured data should represent the main visible content, must not be misleading, and should be up to date ([general structured-data quality guidelines](https://developers.google.com/search/docs/appearance/structured-data/sd-policies#quality-guidelines)).

### Store provenance, not just values

Each imported field should retain:

- original source URL and resolved/canonical URL;
- source site/publisher and author when supplied;
- import timestamp and last successful refresh timestamp;
- extraction method (`json-ld`, `microdata`, `rdfa`, `dom-assisted`, `manual`);
- raw source text for that normalized field where legally retained;
- confidence/review state;
- household edits kept separately from the imported value.

This lets Foodorio explain and repair imports without making the article snapshot itself the domain object.

## Content, attribution, and storage constraints

### Product-safe baseline

Always display a source link and available author/publisher attribution. Keep any declared licence and copyright notice. Attribution is good provenance, but **attribution alone does not grant permission to copy or redistribute**.

Prefer storing:

- source and canonical URLs;
- author/publisher identity;
- normalized factual fields such as times, yield, ingredient facts, and categories;
- household-created corrections, notes, ratings, and photos;
- a small amount of source metadata needed to identify and refresh the import.

Avoid by default:

- a permanent raw HTML snapshot;
- article introductions, anecdotes, or other surrounding prose;
- verbatim creative explanations beyond what is necessary to cook;
- copying and publicly serving source photographs or video;
- bulk or systematic ingestion of a publisher's catalogue.

For remote images, a URL reference is operationally fragile and can leak a household member's request to the source host. Copying the file into Foodorio is more reliable but creates a separate reproduction. Prefer a household-provided image, a licensed source image, or a source-link preview that can disappear. Any image proxy/cache policy needs a retention limit and legal review before SaaS launch.

### Why this constraint matters in Europe

EU law gives authors a broad exclusive right over temporary or permanent reproduction and communication to the public ([Directive 2001/29/EC, Articles 2–3](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32001L0029)). The Directive permits member states to provide a private-copying exception for natural persons acting for non-commercial ends, but this is conditional and nationally implemented; it is not a sound foundation for a commercial SaaS import feature ([Article 5](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32001L0029#d1e2131-10-1)).

EU database rights may separately restrict extraction or reuse of a substantial part of a protected database, and repeated/systematic extraction of insubstantial parts can also be restricted ([Directive 96/9/EC, Articles 7–8](https://eur-lex.europa.eu/legal-content/EN/ALL/?uri=CELEX%3A31996L0009#d1e1317-20-1)). That makes one household member saving one public recipe materially different from Foodorio bulk-importing a source's full catalogue.

As a useful comparison rather than controlling Belgian law, the US Copyright Office says a mere ingredient list or simple directions are generally not copyrightable, while creative explanation, photographs, and illustrations may be ([Circular 33, “Recipes”](https://www.copyright.gov/circs/circ33.pdf)). The distinction supports a facts-and-provenance product design, but it does not settle rights in Europe or override source terms.

Before commercial launch, obtain Belgian/EU legal review of the importer, terms, takedown process, image policy, and household sharing/public-link behavior.

### Access rules and source terms

Automated fetches should identify Foodorio, use conservative rate limits, cache fetch results, and honor the site's `robots.txt`. RFC 9309 standardizes how crawlers interpret that file, while explicitly noting that it is not access control ([Robots Exclusion Protocol](https://www.rfc-editor.org/rfc/rfc9309.html)). Robots permission is therefore not a content licence, and robots denial should be treated as a product stop rather than something to evade.

Per-source terms can impose additional contractual or API conditions. Foodorio should support source adapters only after recording the relevant terms/licence and should prefer a publisher API or explicit permission where one exists.

## Recommended first-release boundary

Build one generic website importer with these promises:

1. Saving a URL always creates a Try Queue entry.
2. Standards-backed extraction attempts to make it a ready recipe.
3. Incomplete imports are visible as needs-review or saved-source entries, never silent failures.
4. Household members can complete or correct the recipe.
5. Foodorio keeps provenance and household edits even if the source later changes.
6. Foodorio does not promise permanent third-party media or full offline copies.

Do not make “works with every recipe website” a first-release promise. Measure actual success against a representative, versioned test corpus of sources the household uses. Record separately:

- URL accepted;
- recipe candidate found;
- ready without edits;
- ready after review;
- metadata only;
- inaccessible.

That corpus is the missing empirical input: standards establish what is possible, not how often publishers supply correct markup. A later implementation spike should set a target only after testing real Foodorio sources.

## Decision gist

Recipe-site capture is feasible as standards-first, best-effort import: treat a recipe as ready only when name, ingredients, instructions, and provenance pass quality checks; otherwise preserve the save as an explicit review/source state, and store normalized facts plus attribution rather than mirroring third-party articles and media.
