# Map confident model picks without confirmation

Amends ADR 0004. ADR 0004 said that parsing maps automatically only through approved deterministic aliases, and that every model or vector candidate needs a Household member's confirmation. The alias mapping misses foods in other languages: an Italian Recipe ("1 cipolla", "2 spicchi d'aglio") stayed unmapped, although the catalog holds onion and garlic. The owner decided (issue #64, 2026-12-13) that a confident model pick maps by itself.

The rule now:

1. The exact alias mapping runs first and stays as it is.
2. For the lines it leaves unmapped, one model call per Recipe gets those lines and the catalog (keys with English and German labels). Per line it answers a catalog key or none, with a confidence: high or low.
3. A high-confidence pick maps the line by itself. A low-confidence pick is a suggestion that a member confirms or rejects in the mapping panel. None leaves the line unmapped.
4. Distinct foods stay distinct. The prompt says that none is the right answer when the catalog does not hold the food (guanciale is not pancetta), and code drops every key that is not in the catalog. The catalog never grows from a Recipe line.

The rule lives in `pickOutcome` in `src/ingredients/ingredient-model-pick.ts`. It runs at Capture (a Workflow step after extraction that never fails the Capture) and through "Suggest Ingredients" in the mapping panel of a Recipe. Without the Gemini key, only the alias mapping runs.

## Considered options

- **Vectors (embeddings and pgvector):** rejected for now. They return the nearest name even when the food is not in the catalog, they need a database extension and a migration, and the catalog has about 400 Ingredients. Worth a new look past about 2,000 catalog names.
- **Confirmation for every model pick (ADR 0004 as written):** rejected. Most picks are plain translations ("cipolla" is onion), and a confirmation for each one is work without value for the member.
- **A canonical English name from the extraction model:** rejected. It only works where a model reads the Source, and a paraphrase stays unmapped.

## Consequences

- A model-picked mapping is stored as `auto`, like an alias mapping, because the `ingredientSource` field has no third value yet. A later migration can add `model`, so a member and the operator can see how a line was mapped.
- A low-confidence suggestion is not stored. At Capture it is dropped; "Suggest Ingredients" computes it again on request. A later migration can store it on the row.
- A member's choice or clearing always wins and is never overwritten by a pick.
- Italian aliases are added to the seed for the common foods, so most Italian lines map without a model call.
