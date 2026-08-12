# Canonical ingredient datasets for Foodorio

Research date: 2026-08-10

## Question

Which authoritative, reusable ingredient catalogs, food taxonomies, or first-party datasets could supply Foodorio-wide **Ingredient** identities for the parsed-recipe MVP? In Foodorio, an Ingredient is the stable base food identity; a **Recipe ingredient** preserves the source wording, quantity, unit, form, preparation, and state while referencing an Ingredient only when the identity is confident.

## Bottom line

No surveyed source is a drop-in Ingredient catalog for that model.

- **FoodOn** has the strongest semantics and identifier-governance fit: generic food-product concepts, resolvable OBO identifiers, an explicit term-stability policy, a CC BY 4.0 license, and separate facets for source, form, state, and processing. It is nevertheless a research ontology, not a recipe-oriented matching dictionary, and its food-product hierarchy also contains precomposed forms such as baby or raw spinach.
- **Open Food Facts' ingredient taxonomy** is the strongest ready-made lexical matching resource: multilingual names, aliases, hierarchy, canonical tags, and an API already designed to canonicalize ingredient strings. Its ODbL share-alike terms can affect a combined database, its human-readable identifiers lack a published permanence contract, and it often models forms or preparations as child ingredients rather than qualifiers.
- **AGROVOC** is the strongest multilingual general-purpose authority layer: dereferenceable concept URIs, preferred and alternative labels, broad language coverage, monthly releases, and APIs/dumps. Its scope is all food and agriculture rather than culinary ingredients, and licensing is clearest only for the six FAO-maintained languages.
- **USDA FoodData Central**, **LanguaL**, and **EFSA FoodEx2** are valuable cross-reference or classification sources but poor primary identity authorities for Foodorio. FoodData Central identifies nutrient records rather than stable food concepts; LanguaL's public artifact is old and its redistribution grant is unclear; FoodEx2 is optimized for exposure and food-safety reporting rather than recipe parsing.
- **Wikidata** is a useful CC0 multilingual alias and cross-link source, but its unrestricted, community-edited graph has no ingredient-specific completeness or granularity contract.

The later catalog-strategy decision therefore has to define a Foodorio-owned normalization layer even if it adopts external identifiers. At minimum that layer needs stable internal Ingredient IDs, source cross-references, curated aliases, explicit qualifier extraction, confidence/provenance, and a governed path for gaps, merges, and deprecations.

## Comparison

| Source | Coverage and granularity | License / redistribution | Identity and aliases | Updates and access | Main constraint for Foodorio |
| --- | --- | --- | --- | --- | --- |
| FoodOn | More than 9,600 generic food-product categories plus facets for organism, anatomical part, physical state, heat treatment, and transformation process | CC BY 4.0 | OBO PURLs; OBO requires changed referents to receive new IRIs and obsolete terms to remain marked; labels and synonyms exist, but the project is English-centric | Versioned OWL artifacts, stable PURL, GitHub, ontology lookup services | Semantically rich but operationally complex; not a curated recipe-ingredient shortlist; some form/state distinctions are precomposed products |
| Open Food Facts ingredient taxonomy | Product-label ingredients with a DAG hierarchy, multilingual names and synonyms; includes bases and children such as spinach, raw spinach, baby spinach, spinach powder, and chopped spinach | Database under ODbL; attribution and share-alike apply, including to combined databases according to Open Food Facts' reuse guidance | Canonical tags such as `en:spinach`; API canonicalizes local-language strings; no published term-ID stability/deprecation policy found | Public JSON/API plus continuously edited GitHub taxonomy source | Excellent matching input, but license compatibility and ID governance need legal/technical isolation; granularity does not match Foodorio directly |
| AGROVOC | More than 41,400 concepts and 1.2 million terms in up to 42 languages across agriculture and food | English, French, Spanish, Arabic, Russian, and Chinese content is CC BY 4.0; other-language rights remain with contributing institutions | Dereferenceable concept URIs; one preferred term and zero or more alternative terms per language | Monthly releases; RDF downloads, REST API, SPARQL, and per-concept JSON-LD/RDF | Broad subject thesaurus, not an ingredient catalog; language-by-language rights and culinary coverage must be audited |
| USDA FoodData Central | Foundation foods, survey foods, branded products, experimental foods, and legacy nutrition records | CC0 / public domain | An FDC ID identifies a data record and changes whenever that record changes; some data types have other IDs such as NDB numbers, food codes, or GTINs | REST API (key required, default 1,000 requests/hour) and CSV/JSON downloads; update cadence varies by data type | Nutrient-record identity, US-oriented descriptions, duplicate forms/products, and no multilingual alias layer make it unsuitable as the canonical Ingredient ID |
| LanguaL | Faceted food description covering biological origin, cooking, preservation, and treatment; more than 40,000 indexed foods reported | Free of charge, but the download page also asserts copyright and gives no explicit open redistribution license | Stable-looking descriptor codes and an eight-language 2017 thesaurus; FoodOn retains LanguaL cross-references | Offline XML and tab-delimited files; latest published thesaurus is 2017 | Valuable conceptual precedent, but stale publication and unclear redistribution terms block straightforward adoption |
| EFSA FoodEx2 | Core and extended food lists, nine hierarchies, and facets for more detailed descriptions | EFSA's current downloadable catalogue release is CC BY 4.0 | Coded terms with maintenance/deprecation artifacts, but no permanence guarantee found in the reviewed primary material | Annual maintenance; downloadable catalogue release, browser, and supporting tools | Designed for intake/exposure and chemical-monitoring reporting; tooling and codes are heavier than recipe matching needs |
| Wikidata | General knowledge graph spanning foods, species, products, and preparations | Structured data is CC0 | Persistent QIDs; merged items redirect rather than being reused; multilingual labels and aliases | REST API, Action API, SPARQL, linked-data responses, and dumps | Useful enrichment/crosswalk source, but community scope and uneven modeling cannot enforce Foodorio's Ingredient boundary |

## Evidence by source

### FoodOn

FoodOn describes itself as an ontology for food materials, their anatomical and taxonomic origins, processed products, and supply-chain components. Its repository is [licensed CC BY 4.0 and publishes OWL artifacts through a stable OBO PURL](https://github.com/FoodOntology/foodon). Its [food-product hierarchy](https://foodon.org/food-facets/food-product/) contains more than 9,600 generic categories and deliberately stops short of brand-specific products.

FoodOn's [facet model](https://foodon.org/food-facets/) is close to Foodorio's desired base-identity/qualifier split: organism and anatomical part are primitive facets, while physical quality, heat treatment, and transformation processes add form or state. FoodOn also documents that a simple term such as an apple carries implicit facets and may be labelled `apple (whole)` to distinguish it. In practice the hierarchy is not uniformly decomposed: its published data includes distinct concepts for spinach, baby spinach, raw spinach, and other forms. Foodorio would still need policy about which FoodOn concepts represent an Ingredient and which collapse to qualifiers.

Identifier governance is unusually strong. OBO requires permanent, resolvable identifiers, and its [term-stability principle](https://obofoundry.org/principles/fp-019-term-stability.html) says a material referent change requires a new IRI; obsolete terms remain present and marked. This is the best surveyed external contract for long-lived references. FoodOn supplies synonyms and accepts term requests through GitHub, but its [OBO naming conventions](https://obofoundry.org/principles/fp-012-naming-conventions.html) center plain-English labels, so multilingual recipe matching would need another layer.

### Open Food Facts ingredient taxonomy

Open Food Facts explicitly uses [multilingual taxonomies to normalize ingredient entries](https://openfoodfacts.github.io/documentation/docs/Product-Opener/v3/taxonomy/get-api-v3-taxonomy-display-tags/). Its taxonomy model provides a canonical identifier, per-language names and synonyms, and a DAG hierarchy; its API can [canonicalize a local-language ingredient string](https://openfoodfacts.github.io/documentation/docs/Product-Opener/v3/taxonomy/get-api-v3-taxonomy-canonicalize-tags/). That directly addresses the lexical side of mapping `feta cheese` or translated variants to one identity.

The [first-party ingredient taxonomy source](https://github.com/openfoodfacts/openfoodfacts-server/blob/main/taxonomies/food/ingredients.txt) shows both the opportunity and the mismatch. It defines `feta` with `feta cheese` as a synonym and many translated names. It also places `raw spinach`, `baby spinach`, `spinach powder`, `cooked spinach`, `spinach leaves`, chopped spinach, and spinach puree under `spinach`. Foodorio could exploit those relationships for parsing but cannot import them literally if raw/cooked/chopped belong to Recipe ingredient qualifiers.

Open Food Facts says its [database is under the Open Database License](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/tutorials/license-be-on-the-legal-side/). Its own [API reuse guidance](https://support.openfoodfacts.org/help/en-gb/12-donnees-api/94-y-a-t-il-des-conditions-pour-utiliser-l-api) summarizes the obligations as attribution and share-alike and warns that combining it with another database can require the resulting database to be open. That does not prevent use, but the catalog strategy must decide whether to accept ODbL for Foodorio's catalog, keep OFF-derived matching data as a separately attributed database, or use the API only as a non-authoritative suggestion source. A published guarantee comparable to OBO's persistent-term policy was not found, so Foodorio should not treat `en:<slug>` tags as its sole durable keys without its own redirect/crosswalk table.

### AGROVOC

FAO describes AGROVOC as a [multilingual controlled vocabulary with more than 41,400 concepts and 1.2 million terms in up to 42 languages](https://www.fao.org/agrovoc/about). In its SKOS-XL model, a concept has a dereferenceable URI, a preferred label, and optional alternative labels in each language; FAO's [format documentation](https://www.fao.org/agrovoc/format) uses maize in English, French, Chinese, and Thai as an example of one concept expressed by multiple terms.

AGROVOC is operationally reusable: FAO provides [downloads, REST services, a public SPARQL endpoint, and per-concept machine-readable formats](https://www.fao.org/agrovoc/index.php/access), while [maintenance documentation](https://www.fao.org/agrovoc/maintenance) says accepted edits are released monthly. That documentation licenses the six FAO-maintained languages under CC BY 4.0 and says copyright for other languages remains with the institutions that authored them. A multilingual Foodorio seed would therefore need a license audit per included language rather than assuming the entire 42-language graph has one license.

AGROVOC's concepts cover all FAO interests—foods, organisms, agriculture, methods, policy, and more. It is a plausible multilingual alias and organism/source reference, but the source does not claim recipe-ingredient completeness or a consistent split between food identity and preparation qualifier.

### USDA FoodData Central

FoodData Central is the easiest dataset to reuse legally: USDA publishes it under [CC0 / public domain](https://fdc.nal.usda.gov/api-guide/), exposes search and food-detail APIs, and publishes complete [CSV and JSON downloads](https://fdc.nal.usda.gov/download-datasets/). It also has strong coverage across foundation foods, foods reported in dietary surveys, branded products, experimental records, and legacy data, with [different update cadences for each data type](https://fdc.nal.usda.gov/data-documentation/).

Its identity model is wrong for Foodorio's canonical Ingredient. USDA's [identifier documentation](https://fdc.nal.usda.gov/help/) says an FDC ID identifies the total published record for a food and a changed record receives a new FDC ID. Some subsets offer NDB numbers, FNDDS food codes, or branded-product GTINs, but those keys have different scopes. Descriptions encode specific forms, preparations, survey foods, and branded products and are designed around nutrient records, not aliases for one culinary identity. FoodData Central is therefore useful for later nutrition cross-references or validation, not as the only Ingredient authority.

### LanguaL

LanguaL is the closest historical precedent for separating food characteristics. Its [official overview](https://www.langual.org/Default.asp) describes a multilingual, faceted thesaurus for biological origin, cooking, conservation, and technological treatment, and reports more than 40,000 indexed foods. Its [downloads page](https://www.langual.org/langual_downloads.asp) provides the 2017 thesaurus in XML and tab-delimited formats and documents English, Czech, Danish, French, German, Italian, Portuguese, and Spanish editions.

The same download page says the software and thesaurus are provided free of charge, but also asserts copyright over the software and database. It does not state a standard open-data license or an explicit redistribution right. The newest listed thesaurus is 2017. Those facts make direct product adoption risky without clarification from LanguaL's rights holder. FoodOn's use of LanguaL concepts and cross-references gives Foodorio a more current, openly licensed path to much of the same semantic heritage.

### EFSA FoodEx2

FoodEx2's [official description](https://www.efsa.europa.eu/en/data/data-standardisation) defines a core list, a more detailed extended list, nine hierarchies, and facets that add properties and aspects to a base food term. This is structurally relevant to Foodorio's distinction between Ingredient and qualifier, and EFSA publishes ongoing annual maintenance material from the same page.

The system's destination is different: it standardizes foods for intake, exposure, and food-safety data. Its multiple reporting hierarchies and facet coding are heavier than a household recipe catalog. The [current EFSA catalogue release](https://zenodo.org/records/18429596), which includes FoodEx2, is downloadable under CC BY 4.0. Annual maintenance can deprecate terms or change relationships, and the reviewed material did not state an OBO-like permanent-ID promise or document a public FoodEx2 REST endpoint. A later decision would still need to pin releases and own migrations between catalogue versions.

### Wikidata

Wikidata can fill alias and cross-link gaps. Its [glossary](https://www.wikidata.org/wiki/Wikidata:Glossary/en) explains that each item has a unique QID plus non-unique labels, descriptions, and aliases in multiple languages; [merged item IDs are persistent and redirect rather than being reused](https://www.wikidata.org/wiki/Help:Merge/en). Structured data is [CC0](https://www.wikidata.org/wiki/Wikidata:Licensing), and Wikidata provides [REST, Action API, SPARQL, linked-data responses, and dumps](https://www.wikidata.org/wiki/Help:Linked_Data_Interface).

Those are attractive mechanics, but Wikidata is a general collaborative graph. It does not promise complete ingredient coverage, culinary curation, or a uniform rule for whether `spinach`, `baby spinach`, and `frozen spinach` are concepts, products, states, or lexical variants. Its safest role is as an external cross-reference and optional alias source behind Foodorio's own validation rules.

## Constraints the catalog-strategy decision must settle

1. **Authority boundary.** Decide whether Foodorio owns Ingredient identity and stores external IDs as cross-references, or adopts one external ID space as authoritative. External-only identity makes provider merges, deprecations, licensing, and gaps part of Foodorio's core availability contract.
2. **Qualifier boundary.** Define deterministic rules for collapsing external terms such as `baby spinach`, `raw spinach`, `spinach powder`, and `chopped spinach` into a base Ingredient plus form/preparation/state—or preserving one as a distinct Ingredient when it is genuinely a different food.
3. **Lexical provenance.** Store every alias with language, source, source version, and review status. This permits CC BY attribution, ODbL isolation if used, rollback of bad mappings, and distinction between curated and machine-suggested aliases.
4. **Stable local IDs and redirects.** Ingredient references in Recipes should survive label edits, external ID changes, merges, and splits. A merge needs a redirect; a split needs human review because existing Recipe ingredients cannot be reassigned safely from text alone.
5. **Gap workflow.** Unknown imported text must remain an unmapped Recipe ingredient until reviewed. Creating a new Ingredient should require a canonical label and duplicate check, with optional upstream term requests or cross-references later.
6. **Confidence and review.** Exact aliases are not always exact identities across languages or contexts. Matching should keep candidate source, method, score, and the original ingredient wording, and auto-map only above a defined confidence threshold.
7. **Language scope.** The MVP must name its supported input languages. FoodOn is semantically attractive but English-oriented; AGROVOC and Open Food Facts offer broader lexical coverage with different license and quality constraints.
8. **Update ingestion.** Pin external source versions, diff releases before applying them, and treat deleted, deprecated, merged, and meaning-changed records as migrations rather than silently overwriting catalog rows.

## Questions left for the later decision

- Is the MVP's primary need a small, high-confidence English/Dutch recipe vocabulary, or broad multilingual coverage from day one?
- Will Foodorio's Ingredient catalog be redistributed or kept as hosted application data? That answer materially affects ODbL suitability.
- Which distinctions should influence future Recipe feasibility—fresh versus frozen, powder versus whole, maturity, species—and which are display-only Recipe ingredient qualifiers?
- Is ontology-level interoperability valuable enough to accept FoodOn's complexity, or are external IDs better kept as optional cross-references behind simpler Foodorio-owned Ingredient identities?
- What measured coverage do the candidate sources achieve on the saved home-POC URL corpus? The desk research cannot answer this; a later benchmark should parse that corpus and compare mapping precision, recall, and review burden.
