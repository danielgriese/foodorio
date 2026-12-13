# Own canonical Ingredient identities

_Amended by ADR 0009: a high-confidence model pick from the catalog now maps by itself; only a low-confidence pick needs a member's confirmation._

Foodorio owns the stable identities in its Ingredient catalog instead of adopting an external ontology or taxonomy as its authority. The first MVP keeps the catalog deliberately small and operator-maintained, with curated German and English Ingredient aliases; externally informed data is included only when its license is explicitly compatible and remains provenance-bearing reference material rather than the source of identity. This avoids provider, licensing, and granularity constraints while preserving the option to add cross-references and multilingual model-assisted matching later.

Labels may change without changing an Ingredient identity, merges retain redirects, and splits require review rather than silently reinterpreting existing Recipe ingredients. Parsing maps automatically only through approved deterministic aliases; uncertain model or vector candidates remain subject to confirmation, and unknown Recipe ingredients remain unmapped. Adding an Ingredient or alias may be followed by an explicit change script that backfills unambiguous mappings across existing Recipes while preserving every Recipe ingredient's original wording and qualifiers.
