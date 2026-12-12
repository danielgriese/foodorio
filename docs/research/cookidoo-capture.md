# Cookidoo capture and deep-link feasibility

Checked 2026-07-28 against public Cookidoo pages and Vorwerk support material. This is a technical/product assessment, not legal advice.

## Decision

Treat Cookidoo as a **linked preview source**, not as a recipe source Foodorio can fully ingest and cook from.

For a Cookidoo item, Foodorio should retain the exact submitted HTTPS URL, the source recipe identifier and locale when they can be parsed, and a refreshable snapshot of public overview fields. It should never promise preparation steps or Guided Cooking inside Foodorio. “Cook” should open the original Cookidoo URL; on supported phones that same URL can open the official app, and from there the household member uses Cookidoo’s own save/plan and device-sync flow.

The public preview is sufficient to make a useful card and, currently, ingredient matching. However, automated extraction is an undocumented and legally sensitive dependency. The Cookidoo terms say previews for unregistered visitors are available at Vorwerk’s discretion, reserve recipe/image rights, restrict commercial use, and prohibit downloading content through means Cookidoo did not provide for that purpose. Before Foodorio becomes a commercial SaaS, obtain permission or a licensed integration; otherwise reduce Cookidoo capture to a link and user-supplied metadata.

## What is public without an account

Public recipe URLs currently follow this observed shape:

`https://<regional-host>/recipes/recipe/<language-region>/r<recipe-id>`

Examples checked:

- [Belgium, Dutch UI: Basil pesto](https://cookidoo.be/recipes/recipe/nl-BE/r39178)
- [Belgium, French UI: the same recipe id](https://cookidoo.be/recipes/recipe/fr-BE/r39178)
- [Germany: Dein Hauptgericht](https://cookidoo.de/recipes/recipe/de-DE/r919122)
- [France: the same Basil pesto recipe id](https://cookidoo.fr/recipes/recipe/fr-FR/r39178)
- [Australia: the same Basil pesto recipe id](https://cookidoo.com.au/recipes/recipe/en-AU/r39178)

All successful checks returned server-rendered HTML to a logged-out request. The pages expose:

- title and hero image;
- compatible Thermomix models/accessories;
- rating and rating count;
- preparation time, total time, and yield;
- ingredient rows, including quantity, unit, description, optionality, and displayed alternatives;
- difficulty, nutrition, categories/collections, and related recipes.

They also publish Open Graph fields for URL, title, description, and image, plus Schema.org `Recipe` JSON-LD with title, image, times, yield, categories, ingredients, nutrition, language, author, and a reference to a separately rendered aggregate rating. The [public German recipe page](https://cookidoo.de/recipes/recipe/de-DE/r919122) demonstrates these overview fields directly.

The JSON-LD is not a complete copy of the visible preview. On the checked Belgian Basil pesto page, the HTML showed six ingredients while `recipeIngredient` contained five and omitted the optional garlic. On the checked German page, displayed optional ingredients and alternatives were likewise absent or flattened in JSON-LD. Therefore:

- Open Graph is enough for a fallback card.
- JSON-LD is a useful first parser, but is not sufficient for reliable ingredient matching.
- Parsing Cookidoo-specific HTML can recover more detail, but is brittle and must remain a replaceable source adapter with fixtures, monitoring, and a user-edit path.

Locale is part of the route and should be retained. The same `r39178` identifier resolved on several regional hosts and locale routes, but that is only observed behavior, not a published identifier contract. A different tested recipe/locale combination returned 404. Foodorio must keep the submitted URL rather than manufacture a preferred-localized URL, and may use the provider recipe id only as a duplicate hint.

## What remains gated

The logged-out pages do **not** expose preparation steps. The preview moves from ingredients and overview facts to a subscription prompt. Registration/membership-backed features include the detailed cooking experience, adding recipes to personal lists or bookmarks, “My Week,” shopping lists, Created Recipes, and Guided Cooking.

Vorwerk’s membership page describes planning, preparation, personalized shopping lists, saving/organizing recipes, sync, and Guided Cooking as subscription benefits: [Cookidoo membership benefits](https://cookidoo.be/foundation/en/get-subscription).

Vorwerk also states that an expired subscription retains bookmarks and collections but hides the detailed recipe description and prevents organizing subscription content: [what happens after cancelling](https://support.vorwerk.com/hc/en-us/articles/360001336445-What-happens-to-my-recipes-if-I-cancel-my-subscription).

No documented public Cookidoo API, OAuth integration, or supported “send this third-party item to my Cookidoo/Thermomix” endpoint was found in first-party product or support material. Authenticated internal HTML fragment endpoints visible in the page source are private implementation details and must not be used.

## Opening Cookidoo and reaching the Thermomix

The stable handoff is the ordinary regional HTTPS recipe URL:

1. Foodorio opens the exact saved URL.
2. If the Cookidoo app is installed and the operating system honors the association, the URL can open the recipe in the app; otherwise it falls back to the public web page.
3. The household member signs in and uses Cookidoo’s own bookmark/list/“Cook Today”/“My Week” action.
4. Cookidoo syncs that account state to the linked Thermomix.

This app handoff is supported by Cookidoo’s first-party domain configuration:

- Its [Apple App Site Association file](https://cookidoo.be/.well-known/apple-app-site-association) assigns `/recipes/recipe/*` to production Cookidoo app identifiers.
- Its [Android Digital Asset Links file](https://cookidoo.be/.well-known/assetlinks.json) delegates Cookidoo URLs to the official `com.vorwerk.cookidoo` package.

That is evidence for standard Universal Link/App Link behavior, not a guarantee that every device will open the app: installation, OS settings, browser behavior, regional app availability, and authentication still apply. Foodorio should label the action “Open in Cookidoo,” not “Open in app,” and should not use an undocumented custom URI scheme.

Vorwerk documents that the TM6 automatically synchronizes with the Cookidoo account connected on the device and that only one Cookidoo account can be linked to a TM6 at a time: [Cookidoo and Thermomix TM6](https://support-gb.vorwerk.com/hc/en-gb/articles/18203367919388-Cookidoo-and-Thermomix-TM6). Vorwerk’s sync guidance says saved/listed/planned recipes become available for Guided Cooking; TM6 sync is automatic, while TM5 requires Cook-Key and a manual sync: [Cookidoo device synchronization](https://support.vorwerk.com/hc/de/articles/360018569959-Wie-synchronisiere-ich-meinen-Thermomix-oder-Cook-Key-mit-dem-Rezept-Portal-Cookidoo).

Foodorio therefore cannot truthfully offer “send to Thermomix” without an official integration. It can only hand the member to Cookidoo and explain that saving or planning there is the bridge to Guided Cooking.

## Reliability and rights boundary

Cookidoo’s current [terms of use](https://cookidoo.de/consent/web/documents/de-DE/latest/tos) are material to the product decision:

- section 1.1.1 says recipe previews for unregistered visitors are optional and available at Vorwerk’s discretion;
- sections 1.3.1–1.3.6 identify recipes, images, and videos as protected content, limit use to personal/non-commercial purposes absent written permission, and restrict copying and downloads by other technical means;
- section 1.3.3 says individual recipes may be withdrawn.

Consequences:

- Do not make Cookidoo extraction a hard requirement for saving a link. Capture must still succeed as a source URL with a title supplied or confirmed by the member.
- Do not attempt to bypass authentication, fetch preparation steps with household credentials, automate Cookidoo account actions, or call private endpoints.
- Do not download/rehost Cookidoo images or recipe text for a commercial release without permission. Remote asset URLs are also mutable and should not be treated as durable originals.
- Mark imported fields with capture time and source, allow member corrections, and keep them refreshable rather than authoritative.
- Before commercialization, seek written permission/API access and obtain a rights review. If unavailable, preserve only a linked bookmark plus member-authored annotations/ingredients.

## Recommended Foodorio behavior

For the household-first release:

- accept and validate regional Cookidoo recipe URLs;
- immediately add the item to the Try Queue even if enrichment fails;
- enrich best-effort from Open Graph/JSON-LD, with a Cookidoo-specific parser only if the household accepts that experimental dependency;
- store `sourceUrl`, parsed `sourceRecipeId`, route locale, captured title, captured image reference, times/yield, ingredient snapshot, and `capturedAt`;
- visually distinguish captured source facts from household edits;
- show “Open in Cookidoo” as the cooking action;
- state that Cookidoo membership may be required for preparation and Guided Cooking.

For a sellable SaaS release, the default should be link-only unless Vorwerk authorizes metadata/ingredient extraction and image use.

