# Centralize household data isolation

Every household-owned record carries an explicit Household identity, while one access module derives the authenticated member's Household and scopes all reads, writes, and relationships to it. Callers cannot choose a Household identity, and cross-Household references are rejected; this small central seam prevents scattered filters from leaking data while preserving support for independent households without introducing multi-Household switching or SaaS administration. Household Members never receive Payload administrator access; developer or operator access is separate infrastructure access outside the Household role model.

Cached Source media is deliberately outside this private boundary: the first release accepts no member uploads, and externally sourced images use opaque but publicly readable URLs.
