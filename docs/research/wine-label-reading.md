# Reading a Wine label with Gemini: front and back photos, tested

_Researched 2026-12-20 for [danielgriese/foodorio#71](https://github.com/danielgriese/foodorio/issues/71). Terms follow `CONTEXT.md`: a **Wine** is producer plus name or cuvée; the vintage belongs to the **Bottle** and the **Wine purchase**._

Markers:

- **[confirmed]**: seen in a real test on 2026-12-20.
- **[docs]**: from Google or AI SDK documentation, not tested here.
- **[not confirmed]**: reasoned, or not testable with the photos at hand.

## Answer

1. **Photos: ask for the front, offer the back.** The front alone gives the producer, the appellation and usually the vintage. The back label often holds the grapes, the alcohol, and on some bottles the vintage. In the tests the back added grapes in 3 of 4 pairs, the alcohol in 3 of 4, and the only vintage in 1 of 4. **[confirmed]**
2. **One call takes both photos and merges them.** All three models merged front and back into one Wine and said which photo each fact came from. No model mixed up two photos of one bottle. **[confirmed]**
3. **Model: `gemini-3.5-flash-lite`, a new `wine` model kind.** It read vintage, grapes and alcohol as well as the stronger models on these labels, at about 3 s and $0.0015 a call. The stronger models were 3 to 6 times slower and 7 to 13 times more expensive with no gain on the facts that matter. Its one miss: tiny rotated alcohol text. **[confirmed]**
4. **"Not on the label" is `null` plus a `basis` per field.** Each field returns `{ value, basis: "printed" | "inferred", photo }`. Vintage, alcohol and grapes must be printed. No model invented a missing vintage, alcohol or grape list in 88 calls. **[confirmed]**
5. **The cropped front makes a usable Wine image.** The model can also return a box around the front label to place the first crop. The crop sheet needs a taller aspect for a label: today it offers 4:3, 1:1 and 4:5. **[confirmed]** for the box on every single-bottle front photo (21 of 21 calls).

The weak point is the **Wine identity**, not the facts. The split between producer and name moved between runs on 2 of 7 bottles. Foodorio must let the member confirm producer and name before it matches an existing Wine. See "Known failure cases".

## How it was tested

- **Photos:** 12 public label photos from Wikimedia Commons (CC BY / CC BY-SA), 11 test cases. Ground truth was read by eye from the full-size photos.
- **Cases:** 3 front-and-back pairs, each sent as front only, back only (one pair), and both; one whole bottle with a small label; one label between two other bottles; one photo with front and back side by side; one back label without a vintage; one photo of two different wines.
- **Call:** AI SDK `generateText` with `Output.object` (zod schema) through `@ai-sdk/google` 4.0.139, the same path as `src/extraction/llm/index.ts`. Default thinking level and media resolution per model. Photos at their Commons size, at most 1,920 px on the long edge. The app shrinks uploads to 2,000 px first (`src/lib/photo-upload.ts`), so this is close.
- **Runs:** 88 calls: `gemini-3.5-flash-lite` 55 (5 per case), `gemini-3.8-flash` 22 (2 per case), `gemini-4-hydrogen` 11 (1 per case). Two prompt versions (see "Prompt"). Total spend about $0.52.
- **Not tested:** real phone photos with glare, curved labels shot at an angle, very dark or gold-on-black labels beyond the one Amarone photo, German labels beyond one photo, and labels with no Latin script.

## What each photo gives

| Bottle | Front only | Back adds |
| --- | --- | --- |
| Sainte Magdeleine, Côtes de Provence rosé | producer, appellation, vintage 2018 | grapes (Grenache, Cinsault, Mourvèdre, Syrah), 13 %, the colour in words, the full name (cut off on the front) |
| Poll-Fabaire Auxerrois, Moselle Luxembourgeoise | producer, grape, appellation, Grand Premier Cru | **the vintage 2002** (front has none), 12.0 % |
| La Cave de la Reine Jeanne, Arbois Traminer | producer, appellation, vintage 2006, grape, 12.5 % | the grape's real name: "Savagnin, of the Traminer family" |
| Vaona Pegrandi Amarone (front and back in one photo) | producer, name, appellation, Classico, vintage 2004 | grapes (Corvina, Rondinella, Molinara), 16 % |
| Château Desmirail, Margaux (back only) | n/a | everything except the vintage: grapes with percentages, 12.5 %, 3ème Grand Cru Classé |

Rule of thumb: the front names the Wine, the back describes it. European back labels carry the legal block (alcohol, allergens, bottler), so the alcohol is often only there. **[confirmed]** on these bottles; the legal reason is **[not confirmed]**.

## Accuracy by field

Counts over all calls. "Invented" means a value where the label has none.

| Field | flash-lite (55) | 3.8-flash (22) | hydrogen (11) |
| --- | --- | --- | --- |
| Vintage right | 50 of 50 | 20 of 20 | 10 of 10 |
| Vintage invented | 0 | 0 | 0 |
| Alcohol right | 45 of 50 | 20 of 20 | 10 of 10 |
| Alcohol missed (`null`) | 5: all Poujeaux, tiny rotated text | 0 | 0 |
| Grape list right | 55 of 55 | 22 of 22 | 11 of 11 |
| Grapes invented (Poujeaux, Sainte Magdeleine front) | 0 | 0 | 0 |

The two-wine photo is left out of the vintage and alcohol counts: the models picked different bottles (see below).

Appellation and region were right in every call, but the wording varied: "Moulis" or "Moulis-en-Médoc"; "Amarone della Valpolicella" with "Classico" in the appellation or in the classification; "Moselle Luxembourgeoise" with or without "Appellation Contrôlée". **[confirmed]**

## Time and cost per call

| Model | Median time | Slowest | Cost per call | Input tokens, 1 photo / 2 photos |
| --- | --- | --- | --- | --- |
| `gemini-3.5-flash-lite` | 2.6 to 3.3 s | 6.5 s | $0.0013 to $0.0020 | about 1,240 / 2,330 |
| `gemini-3.8-flash` | 12.6 to 13.2 s | 62.7 s | $0.004 to $0.036 | about 1,240 / 2,330 |
| `gemini-4-hydrogen` | 9.9 s | 21.5 s | $0.014 to $0.035 | about 4,470 / 5,560 |

- Prices per 1M tokens: flash-lite $0.30 in / $2.50 out; 3.8-flash $0.75 / $3.75 (rises to $1.50 / $7.50 on 2027-01-01); hydrogen $1.50 / $7.50. Thinking tokens are billed as output. **[docs]** ([pricing](https://aistudio.google.com/docs/pricing), [thinking](https://aistudio.google.com/docs/thinking))
- Default thinking: flash-lite "minimal", 3.8-flash "medium", hydrogen "high". **[docs]** This explains the time spread. 3.8-flash spent up to 9,454 thinking tokens on the two-wine photo and took 63 s. **[confirmed]**
- An image costs 1,120 tokens at the default media resolution on Gemini 3 and 4 models. **[docs]** ([media resolution](https://aistudio.google.com/docs/media-resolution)) flash-lite and 3.8-flash matched that. Hydrogen used about 4,300 tokens per image. **[confirmed]**; the reason is **[not confirmed]**.
- A Household that adds 200 Wines with two photos each spends about $0.40 on flash-lite, about $4 on hydrogen.

## Model choice

Use **`gemini-3.5-flash-lite`** for Wine labels, as a new `wine` model kind in `src/extraction/models.ts` with its own `GEMINI_WINE_MODEL` variable. Do not reuse the `vision` kind:

- The `vision` kind defaults to `gemini-4-hydrogen` because recipe photos needed small printed fractions read right (`models.ts`). Labels have large type and short text. The facts that matter were equal on all three models here.
- flash-lite returned in 2 to 7 s. A member stands at a shelf or a table with the bottle in hand, so time matters more than for a recipe page.
- If a later test with real phone photos shows misses, switch the `wine` kind to a stronger model with the variable. No code change is needed.

What the stronger models did better, none of it essential:

- They read the tiny rotated alcohol on the Poujeaux label (12.5 %); flash-lite returned `null`, which is safe.
- They noticed the neighbour bottles on the Poujeaux photo and warned about them.
- 3.8-flash and hydrogen kept "Pegrandi" and "Classico" in the right fields more often.

## Output shape

### Recommended schema

```ts
const fact = <T extends z.ZodTypeAny>(value: T) =>
  z.object({
    value: value.nullable(),
    basis: z.enum(["printed", "inferred"]).nullable(),
    photo: z.number().int().nullable(), // 1-based photo where the value is printed
  });

const WineLabelSchema = z.object({
  wineCount: z.number().int(), // 1 for front + back of one bottle
  producer: fact(z.string()),
  name: fact(z.string()), // cuvée or vineyard name; null when the label has none
  vintage: fact(z.number().int()), // goes to the Bottle / Wine purchase, not the Wine
  grapes: fact(z.array(z.object({ name: z.string(), percent: z.number().nullable() }))),
  appellation: fact(z.string()),
  region: fact(z.string()),
  country: fact(z.string()),
  classification: fact(z.string()), // Grand Cru Classé, Classico, Auslese …
  color: fact(z.enum(["red", "white", "rose", "orange", "sparkling", "sweet", "fortified"])),
  alcoholPercent: fact(z.number()),
  labelBox: z.array(z.number().int()).nullable(), // front label in photo 1, [ymin, xmin, ymax, xmax], 0–1000
  warnings: z.array(z.string()),
});
```

Gemini supports `null` through a type array, and the AI SDK maps zod `.nullable()` to it. **[docs]** ([structured output](https://aistudio.google.com/docs/structured-output)) Every call in the test returned valid JSON for this schema. **[confirmed]**

### "Not on the label" rules

Put these in the prompt, and enforce them again in code:

1. **Printed-only fields: vintage, alcohol, grapes.** The prompt says "must be printed, else null". The code drops a value with `basis: "inferred"` on these fields. No call broke this rule. **[confirmed]**
2. **Inferable fields: region, country, colour, and sometimes producer or appellation.** The model may fill them from wine knowledge with `basis: "inferred"`. Foodorio shows them with the existing Estimate marker, so the member sees that the label did not say so. Examples: Margaux → Bordeaux, Côtes de Provence → Provence, colour "red" for a Margaux.
3. **`photo`** tells the review screen where to point. The two-photo calls set it right for every printed field. **[confirmed]**
4. **`warnings`** carry cut-off words, several wines, and doubts. Show them on the Capture draft, as the Recipe Capture does.
5. Google's own advice: JSON that fits the schema can still be wrong, so validate the values in the app. **[docs]** Simple checks: a vintage from 1900 to the current year, alcohol from 5 to 23 %, grape percentages that sum to about 100.

### Prompt

The tested system prompt, version 2:

```text
You read wine labels from photos of one bottle (front label, back label, or both).
Merge the photos into one wine. Prefer the printed text; copy names as printed (keep accents).
Never guess a printed fact. Vintage, alcohol, and grapes must be printed on a label, else null.
Producer, appellation, region, country, and color may be inferred from wine knowledge only when clearly implied; mark them basis 'inferred'.
If a word is cut off or unreadable, give what is legible and add a warning.
If the photos show several different wines, set wineCount and read only the most prominent one, with a warning.
Producer: the estate, château, domaine, winery or brand that makes the wine, as printed (e.g. 'Château Desmirail', 'Dr. Loosen'). If only a bottler line names a company, use it.
Name: the cuvée, vineyard or fantasy name that tells this wine apart from the producer's other wines. It is never the producer, a grape, the appellation, a classification, or a style word. null when the label has no such name.
Write names in normal capitalization even when the label uses capitals. Complete a word cut off at a label edge only when another photo shows it in full; else keep the visible part and warn.
```

Version 2 added the last three lines. On flash-lite they fixed "Auxerrois" as the name (4 of 4 version-1 calls wrong, 0 of 6 version-2 calls). They did not fix "Traminer" as the name. **[confirmed]**

## Two photos in one call

- Send both photos as `file` parts in one user message, front first, then a short text. This is the same shape as `extractWithModel` today. **[confirmed]**
- Gemini takes up to 3,600 images per request and 20 MB inline per request. Two phone photos at 2,000 px fit with room to spare. **[docs]** ([image understanding](https://aistudio.google.com/docs/image-understanding))
- The merge worked in every two-photo call. The models took the vintage from the front and the grapes and alcohol from the back. When the front cut off "SAINTE MAGDEL…", they took the full name from the back. **[confirmed]**
- One photo that shows the front and back side by side also worked (the Amarone case). **[confirmed]**
- Recommendation: one call after the member has taken the photos. Do not read the front first and the back later. One call costs less than two, and the merge happens in the model, not in Foodorio code.

## The front photo as Wine image

- The existing `PhotoCropSheet` (`src/components/photo-crop-sheet.tsx`) fits. It crops in the browser and returns a JPEG; the Recipe Capture uses it for the dish image.
- **Aspect:** a front label is portrait, about 3:5 to 4:5. On the Jura bottle the label crop was 484 × 829 px (about 3:5). The sheet offers 4:3, 1:1 and 4:5. Pass `initialAspect` with 3:4 or 2:3 for Wines. A whole-bottle image would need about 1:3, and the cards would then show mostly glass. Crop to the label.
- **Label box:** with the `labelBox` field, flash-lite returned a good front-label box in 23 of 27 calls on photos with a front label, and in 21 of 21 calls on single-bottle front photos. Example: the Jura bottle box `[599, 274, 924, 689]` matched the label within about 2 % of the photo height (the top edge was a little low). Gemini detection uses this `[ymin, xmin, ymax, xmax]`, 0–1000 convention. **[docs]** ([image understanding](https://aistudio.google.com/docs/image-understanding)) Failures: on the two-wine photo one run returned `[-1, -1, -1, -1]`, one a box from y = −3. On the side-by-side photo one run returned the whole photo. **[confirmed]** Use the box only to place the first crop, with about 5 % padding. Check that it lies inside 0–1000 and covers at least 10 % of the photo; else start from the centre.
- **Quality:** a phone photo at 2,000 px gives a label crop of about 500 to 1,200 px on the long edge. That is enough for a card and a detail header. **[confirmed]** on the Commons photos; glare and bottle curve on real phone photos are **[not confirmed]**.

## Known failure cases

Ranked by how much they matter for the Wine collection.

1. **Producer versus name moves between runs.** Sainte Magdeleine came back as producer "Famille Sack-Zafiropulo" with name "Sainte Magdeleine", or as producer "Sainte Magdeleine" with no name, or once as "Clos Sainte Magdeleine (inferred)". Both readings are defensible: the label shows the estate brand large and the family as vignerons. Because a Wine is producer plus name, this can create a second Wine for the same bottle. **Fix:** on the Capture draft, the member confirms producer and name. Match an existing Wine on producer and name together, with a loose comparison (case, accents, "Château"/"Domaine" prefixes), and offer the match instead of creating a new Wine. **[confirmed]**
2. **A grape or appellation as the name.** flash-lite put "Traminer" in the name in 10 of 10 Jura calls; 3.8-flash and hydrogen did it once each. flash-lite also used "Auxerrois" as the name in 4 of 4 version-1 calls. The version-2 rule fixed Auxerrois but not Traminer. **Fix:** in code, set the name to `null` when it equals a grape, the appellation or the classification. **[confirmed]**
3. **Grape synonyms.** The Jura front says "Traminer"; the back says the wine is from Savagnin, "of the Traminer family". With both photos, every model chose "Savagnin". Neither is wrong. Store the grape as returned and do not try to map synonyms in this step. **[confirmed]**
4. **Two wines in one photo.** All models set `wineCount: 2` and warned. flash-lite and 3.8-flash (one run) read the left bottle; hydrogen and 3.8-flash (other run) read the right one. **Fix:** when `wineCount > 1`, tell the member to take one bottle per photo, and do not save the draft as is. **[confirmed]**
5. **Cut-off words.** Version 1 of the prompt let flash-lite complete "SAINTE MAGDEL…" from knowledge, and hydrogen kept "SAINTE MAGDEL". Both warned. Version 2 asks for the visible part plus a warning, unless the back shows the word in full. **[confirmed]**
6. **Tiny rotated alcohol text.** flash-lite returned `null` on the Poujeaux label in 5 of 5 runs. This is a safe miss. The member can type it, or the back photo carries it. **[confirmed]**
7. **The vintage only on the back or the neck.** The Poll-Fabaire front has no year; only the back label and the neck strip show 2002. With the front only, every model returned `null`, which is right. The draft must not show "no vintage" as a fact. Show it as "not found, add it", because the Bottle may still have one. **[confirmed]**
8. **Colour from knowledge.** Colour is rarely printed. It came back as `inferred` in almost all calls; hydrogen once refused to guess it on the front-only rosé. Show it as an Estimate. **[confirmed]**
9. **Wording of the appellation.** "Moulis" or "Moulis-en-Médoc", and "Classico" or "DOC" in the appellation or in the classification. This does not break the identity, but filters by appellation will need a loose match later. **[confirmed]**

## Sources

- Live tests on 2026-12-20: 88 calls through the AI SDK Google provider with the project's Gemini key. Scripts and results stayed in the session scratchpad and are not in the repo.
- Photos (Wikimedia Commons): "Wine Label - Front of Bottle - Sainte Magdeleine - Cotes de Provence - 2018", "Wine Label - Back of Bottle - Sainte Magdeleine - Cotes de Provence", "Luxembourg Auxerrois label", "Luxembourg Auxerrois back label", "Jura Arbois Traminer 2006 bottle", "Jura Traminer back label", "Wine label - 1998 Château Poujeaux", "Front and back label of Amarone della Valpolicella", "Desmirail 2014 back label", "Dr Loosen and Robert Weil wine bottles" (`https://commons.wikimedia.org/wiki/File:<name>.jpg`).
- Gemini docs (read 2026-12-20): [image understanding](https://aistudio.google.com/docs/image-understanding), [media resolution](https://aistudio.google.com/docs/media-resolution), [structured output](https://aistudio.google.com/docs/structured-output), [thinking](https://aistudio.google.com/docs/thinking), [pricing](https://aistudio.google.com/docs/pricing), [models](https://aistudio.google.com/docs/models). The old `ai.google.dev/gemini-api/docs/*` URLs redirect there.
- AI SDK: `@ai-sdk/google` 4.0.139 type definitions (`mediaResolution` and `thinkingConfig.thinkingLevel` provider options).
- Code: `src/extraction/models.ts`, `src/extraction/llm/index.ts`, `src/extraction/adapters/photo-pages.ts`, `src/components/photo-crop-sheet.tsx`, `src/components/capture-review-extras.tsx`, `src/lib/photo-upload.ts`.
