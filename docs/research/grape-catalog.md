# A source list of Grapes and Grape aliases for the Grape catalog

_Researched 2026-12-21 for [danielgriese/foodorio#76](https://github.com/danielgriese/foodorio/issues/76) (map issue #69, decision #72). This is a product and technical assessment, not legal advice._

## Bottom line

1. **Use Wikidata as the seed source, and VIVC as the identity reference.** Wikidata is CC0, has a SPARQL endpoint, and holds labels and aliases in English, German, French and Italian. About 1,690 Wikidata grape items carry a VIVC number (property P3904). VIVC is the scientific authority on which names denote the same variety, but it publishes no licence and no bulk export.
2. **Hand-curate the aliases.** Wikidata aliases are useful raw material but are noisy. They hold quality terms ("Riesling-Hochgewächs"), crossing formulas ("Riesling x Sylvaner"), and homonyms ("Johannisberger" sits on both Riesling and Silvaner). Every alias needs review before it becomes an approved Grape alias.
3. **Start with about 150 to 200 Grapes.** World-wide, 33 varieties cover half of the vineyard area. In Germany, 10 varieties cover about 74 % of the area. Add the 15 to 25 PIWI varieties that German labels show, because the Household owner names them.
4. **Copy the Ingredient catalog pattern.** A versioned seed file in code (`key | colour | names per language`), an add-only sync script, alias-first mapping, then one model pick over the catalog for the rest (ADR 0004, ADR 0009). Store the VIVC number as a cross-reference on each Grape, not as its identity.

## The question

Which source can seed Foodorio's shared Grape catalog: canonical Grapes and approved Grape aliases (for example Shiraz to Syrah, Grauburgunder to Pinot Gris) in English, German, French and Italian? How well does it cover PIWI varieties? How large is a useful first catalog? How does the Grape catalog reuse the Ingredient catalog approach?

Domain terms (`CONTEXT.md`): a **Grape** is the Foodorio-owned identity. A **Grape alias** is another name for it. A **Wine grape** keeps the written name and an optional share, and references a Grape only when the identity is clear. An unknown grape stays unmapped.

## Comparison

| Source | Coverage | Aliases in en/de/fr/it | Licence | Bulk access | Role for Foodorio |
| --- | --- | --- | --- | --- | --- |
| VIVC (JKI Geilweilerhof) | About 23,000 cultivars, breeding lines and species; the result list shows 26,070 records | Very many synonyms per variety (Syrah: 102), not tagged by language; names in capitals | No licence; "©Julius Kühn-Institut" only; re3data lists the data licence as "Copyrights" | No export; web pages and a PDF per passport | Identity reference: VIVC number as cross-reference, manual look-ups |
| Wikidata | About 1,690 items with a VIVC number; 1,450 have a German label, 1,310 an Italian label | Labels and aliases per language; often good for major grapes, uneven and noisy | CC0 | SPARQL endpoint, API, dumps | Seed source for names and aliases |
| OIV list of vine varieties and synonyms | 2013 edition: 35 national lists, 6,154 principal names | Synonyms per country, "no standardisation" in their use | OIV publication; no open licence found | PDF only, last full edition 2013 | Cross-check only; old and hard to parse |
| EU Regulation 2019/33, Annex IV | Only variety names that contain a protected place name | Few, legal only | EU law text (free reuse) | EUR-Lex text | Not a catalog; ignore |
| Destatis / DWI statistics | Top German varieties by area | German official names | Copyright line, open figures | HTML tables | Input for the first-catalog size |

## Evidence by source

### VIVC

- VIVC calls itself an encyclopedic database of "around 23000 cultivars, breeding lines and Vitis species" ([VIVC home](https://www.vivc.de/index.php?r=site%2Findex)). The passport search lists 26,070 records ([VIVC passport search](https://www.vivc.de/index.php?r=passport%2Fresult)).
- One variety has one prime name, a VIVC number, berry colour, country, pedigree and synonyms. Syrah is VIVC 11748 with 102 synonyms, among them "Blaue Schiraz" and "Blaue Sirah" ([VIVC Syrah](https://www.vivc.de/index.php?r=passport%2Fview&id=11748)).
- Synonyms are not tagged by language and include many historic or local names. A recipe-style alias list needs a selection, not the full set.
- **Licence.** The site names no licence. The footer shows "©Julius Kühn-Institut", and the disclaimer covers only accuracy and liability ([VIVC disclaimer](https://www.vivc.de/index.php?r=site%2Fdisclaimer)). The JKI legal notice covers only image rights ([JKI Impressum](https://www.julius-kuehn.de/impressum)). The re3data registry lists data access as "open" and the data licence as "Copyrights" ([re3data VIVC](https://www.re3data.org/repository/r3d100013221)).
- **Bulk export.** No export or API exists. Each passport has a PDF view. Scraping the synonym tables would be a substantial extraction from a database, which the EU database right can protect ([Directive 96/9/EC](https://eur-lex.europa.eu/eli/dir/1996/9/oj)). Looking up single varieties by hand and storing the VIVC number is safe; copying synonym lists in bulk needs JKI's written consent.
- **Citation.** VIVC asks for "Röckel et al. (year): Vitis International Variety Catalogue - www.vivc.de" with the access date ([VIVC home](https://www.vivc.de/index.php?r=site%2Findex)).

### Wikidata

- Structured data in Wikidata is CC0 ([Wikidata licensing](https://www.wikidata.org/wiki/Wikidata:Licensing)). Items have a stable QID and per-language labels and aliases. The earlier ingredient research gives the details ([canonical-ingredient-datasets.md](canonical-ingredient-datasets.md#wikidata)).
- Property **P3904, "VIVC grape variety ID"**, links an item to its VIVC passport ([P3904](https://www.wikidata.org/wiki/Property:P3904)).
- A SPARQL count on 2026-12-21 ([query service](https://query.wikidata.org/)) gave 1,686 items with P3904. Of these, 1,453 have a German label and 1,311 an Italian label.
- Alias quality for major grapes, from the same queries:
  - Good: Syrah has "Shiraz"; Pinot gris has "Grauburgunder", "Grauer Burgunder", "Pinot grigio"; Pinot noir has "Spätburgunder", "Blauburgunder"; Müller-Thurgau has "Rivaner"; Zinfandel has "Primitivo"; Blaufränkisch has "Lemberger", "Kékfrankos"; Mourvèdre has "Monastrell", "Mataró".
  - Gaps: Tempranillo has no aliases (no "Tinta Roriz", no "Aragonez"). Pinot gris lacks "Ruländer".
  - Noise: Riesling has "Riesling-Hochgewächs" (a German quality term). Müller-Thurgau has "Riesling x Sylvaner". Grenache has "Alicante", which also names Alicante Bouschet.
  - Homonyms: "Johannisberger" is an alias of both Riesling and Silvaner.
  - Duplicates: the items Schiava (German label "Vernatsch") and Trollinger both carry VIVC 10823.
  - Wrong facts: Souvignier gris is described as an "Italian grape variety" ([Q2304838](https://www.wikidata.org/wiki/Q2304838)); VIVC says Germany.
- Conclusion: Wikidata is a good, legal start for the name lists, and every alias needs review.

### OIV list of vine varieties and their synonyms

- The OIV list compiles national lists of member countries. The 2013 edition holds 35 national lists and 6,154 principal names ([OIV list 2013, PDF](https://www.oiv.int/public/medias/2273/oiv-liste-publication-2013-complete.pdf)).
- The OIV states that synonyms differ by country, and that there is still no standardisation in their use.
- It is a large PDF with no open licence and no newer full edition. It adds little over VIVC and Wikidata for a first catalog.

### EU labelling list

- Annex IV of [Regulation (EU) 2019/33](https://eur-lex.europa.eu/eli/reg_del/2019/33/oj) lists only variety names and synonyms that contain or refer to a protected place name (for example "Agiorgitiko" and "Mount Athos"). It restricts labels. It is not a variety catalog.

## PIWI coverage

PIWI varieties (fungus-resistant) are about 4 % of the German vineyard area in 2025, about 4,000 ha, up 10 % on 2024. Souvignier Gris has 766 ha and Cabernet Blanc 356 ha ([Wines of Germany, 2026-04-12](https://www.winesofgermany.com/news-media/news/news/1694/mehr-robuste-rebsorten-in-deutschland)).

| Variety | VIVC | Wikidata with VIVC number |
| --- | --- | --- |
| Souvignier gris | 22629 ([passport](https://www.vivc.de/index.php?r=passport%2Fview&id=22629)) | Yes, Q2304838 |
| Cabernet blanc | 22355 | Yes, Q1024777 |
| Solaris | 20340 | Yes, Q1082330 |
| Muscaris | 22628 ([search](https://www.vivc.de/index.php?r=passport%2Fresult&PassportSearch%5Bleitname%5D=MUSCARIS)) | Item exists (Q139941715), no VIVC number |
| Sauvignac | 22322 ([search](https://www.vivc.de/index.php?r=passport%2Fresult&PassportSearch%5Bleitname%5D=SAUVIGNAC)) | Item exists, no VIVC number |
| Floreal (French ResDur) | 25805 ([search](https://www.vivc.de/index.php?r=passport%2Fresult&PassportSearch%5Bleitname%5D=FLOREAL)) | Not found |
| Johanniter, Regent, Cabernet Cortis, Cabernet Jura, Calardis blanc, Divico, Helios, Bronner, Pinotin, Prior, Monarch, Baron, Villaris, Felicia, Phoenix, Rondo, Merzling | Present | Yes, all with VIVC number |

Not checked in this pass: Satin Noir, Sauvignon Kretos, Sauvignon Rytos, Soreli, Fleurtai, Voltis, Artaban, Vidoc.

Findings:

1. **VIVC covers PIWIs well,** including recent ones such as Floreal. New breeder names enter VIVC early.
2. **PIWIs have almost no synonyms.** Souvignier gris has only the breeding codes "FR 392-83" and "Freiburg 392-83". A PIWI Grape needs one name and maybe its breeding code.
3. **Wikidata covers the established PIWIs** but lags on new ones (Muscaris, Sauvignac).
4. **Very new varieties stay unmapped** until Foodorio adds them. This matches the Wine grape rule in `CONTEXT.md`.

## How large a first catalog is

- World-wide: of about 10,000 known varieties, 13 cover more than a third of the vineyard area, and 33 cover half ([OIV focus 2017, PDF](https://www.oiv.int/public/medias/5888/en-distribution-of-the-worlds-grapevine-varieties.pdf); summary on [oiv.int](https://www.oiv.int/node/1361)).
- Germany 2025: the 10 varieties in the Destatis table cover 75,729 ha of 101,965 ha, about 74 % ([Destatis Rebfläche](https://www.destatis.de/DE/Themen/Branchen-Unternehmen/Landwirtschaft-Forstwirtschaft-Fischerei/Wein/Tabellen/rebflaeche.html)).
- Area is not the same as labels in a Household. A German Household buys many imports, and blends on back labels name minor grapes (Petit Verdot, Carignan, Cinsault). Supermarket and wine-shop labels concentrate on the international grapes plus the main grapes of Italy, Spain, France, Austria, Portugal and Germany.

Recommended first catalog: **about 150 to 200 Grapes.**

- About 60 international and French grapes (Cabernet Sauvignon, Merlot, Syrah, Pinot noir, Chardonnay, Sauvignon blanc, Grenache, and the Bordeaux, Rhône and Loire blending grapes).
- About 30 German and Austrian grapes (Riesling, Müller-Thurgau, Silvaner, Grauburgunder, Weißburgunder, Spätburgunder, Dornfelder, Portugieser, Trollinger, Schwarzriesling, Lemberger, Grüner Veltliner, Zweigelt).
- About 40 Italian grapes, about 25 Spanish and Portuguese grapes, and about 10 from other countries (Furmint, Assyrtiko, Malbec, Carmenère, Pinotage).
- About 20 PIWI grapes from the German area list.

This is half the size of the Ingredient catalog (about 400 Ingredients). One evening of curation with a Wikidata export as a draft fits it. Grow the catalog from unmapped Wine grapes, the same way the Ingredient catalog grows.

## Seeding approach: reuse the Ingredient catalog pattern

The Ingredient catalog (`src/ingredients/`) maps well onto Grapes:

| Ingredient catalog | Grape catalog |
| --- | --- |
| `catalog-data.ts`: `key \| category \| German \| English`, Italian in `ITALIAN_TEXT`, `CATALOG_VERSION` | `grape-data.ts`: `key \| colour \| vivc \| English \| German \| French \| Italian`, `GRAPE_CATALOG_VERSION` |
| First name per language is the label; every name is an approved alias | Same. One canonical name (usually the VIVC prime name in normal case, for example "Syrah", "Pinot Gris"); the rest are aliases |
| `npm run ingredients:sync`: upsert by key, add-only | `grapes:sync`, same rules |
| Alias-first mapping (`buildIngredientIndex`, `normalizeIngredientText`) | Same index; normalization must also fold case and accents ("Mourvèdre", "Mourvedre", "MOURVEDRE") and hyphens ("Müller-Thurgau", "Müller Thurgau") |
| One model pick per Recipe for unmapped lines, high or low confidence (`pickOutcome`, ADR 0009) | One model pick per Wine for unmapped Wine grapes. A model knows most synonyms, so it covers alias gaps |
| `mergedInto` redirect, splits need review (ADR 0004) | Same; useful when two catalog Grapes turn out to be one VIVC variety |

Steps for the seed:

1. Run one SPARQL query for items with P3904 and their en, de, fr and it labels and aliases. Store the CSV result in the repo as reference material with its date. CC0 needs no attribution, but name the source.
2. Pick the first 150 to 200 Grapes from that CSV by the lists above.
3. Curate each line by hand. Remove quality terms, crossing formulas and ambiguous homonyms. Add missing common aliases (Tinta Roriz, Ruländer, Aragonez).
4. Check unclear identities against the VIVC passport, and record the VIVC number on the line.
5. Write the result to the seed file and run the sync.

Grape-specific rules the seed must state:

1. **Colour mutations are separate Grapes when labels treat them so.** VIVC lists Pinot noir, Pinot gris and Pinot blanc as separate varieties (9279, 9275, 9272), and labels name them separately. Keep them separate.
2. **Same DNA, different label tradition: one Grape.** Zinfandel and Primitivo share VIVC 9703; Grenache and Cannonau share 4461. Make one Grape with aliases. The Wine grape keeps the written name, so the label word stays visible.
3. **Ambiguous names are not aliases.** "Johannisberger", "Alicante", "Muscat" or "Moscato" alone, and "Pinot" alone stay unmapped by the alias step. The model pick may resolve them with context (region, country) at low confidence.
4. **Muscat is a family.** Keep the main Muscats separate (Muscat blanc à petits grains, Muscat of Alexandria, Muscat Ottonel), and leave plain "Muscat" for the model pick.

## Questions left open

- Does the Grape alias `language` field need `fr` and `it` from day one? The Ingredient catalog keeps Italian in code because its alias field holds only `de` and `en` (`src/ingredients/catalog-data.ts`). A Grape catalog without migration debt would add all four languages at the start.
- Is a breeding code (for example "FR 392-83") worth an alias? It appears on few labels.
- Should Foodorio ask JKI for written consent to use VIVC synonyms in bulk? It is only needed if the Wikidata draft plus a model pick proves too thin.

## Sources

- VIVC: [home](https://www.vivc.de/index.php?r=site%2Findex), [disclaimer](https://www.vivc.de/index.php?r=site%2Fdisclaimer), [Syrah passport](https://www.vivc.de/index.php?r=passport%2Fview&id=11748), [Souvignier gris passport](https://www.vivc.de/index.php?r=passport%2Fview&id=22629)
- [re3data entry for VIVC](https://www.re3data.org/repository/r3d100013221)
- [JKI Impressum](https://www.julius-kuehn.de/impressum)
- [Directive 96/9/EC on the legal protection of databases](https://eur-lex.europa.eu/eli/dir/1996/9/oj)
- [Wikidata licensing](https://www.wikidata.org/wiki/Wikidata:Licensing), [Property P3904](https://www.wikidata.org/wiki/Property:P3904), [Wikidata Query Service](https://query.wikidata.org/)
- [OIV international list of vine varieties and their synonyms, 2013](https://www.oiv.int/public/medias/2273/oiv-liste-publication-2013-complete.pdf)
- [OIV focus 2017: distribution of the world's grapevine varieties](https://www.oiv.int/public/medias/5888/en-distribution-of-the-worlds-grapevine-varieties.pdf)
- [Regulation (EU) 2019/33](https://eur-lex.europa.eu/eli/reg_del/2019/33/oj)
- [Destatis: Rebfläche nach Rebsorten](https://www.destatis.de/DE/Themen/Branchen-Unternehmen/Landwirtschaft-Forstwirtschaft-Fischerei/Wein/Tabellen/rebflaeche.html)
- [Wines of Germany: more robust grape varieties in Germany, 2026-04-12](https://www.winesofgermany.com/news-media/news/news/1694/mehr-robuste-rebsorten-in-deutschland)
