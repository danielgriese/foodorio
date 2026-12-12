# Manage members in the app with one-time access links

The private release has no email login (ADR-0003's invitations are deferred), so a Household member enters through a personal access link. Members are now added, re-linked, and removed on the Household screen by any active member, instead of through `HOUSEHOLD_MEMBERS` and a redeploy. An access link is shown only by the operation that creates it; Foodorio never shows an existing link again, and a lost or exposed link is replaced by a new one, which ends the old link and that member's sessions. This keeps a link from being read later by another member or from a borrowed device, at the cost of one extra step when a link is lost.

## Decision

- Add, new access link, and remove are GraphQL mutations over `src/household/household-members.ts`. Each derives the Household from the caller's active membership (ADR-0002) and runs in one transaction that first locks the Household row.
- An app-created access key is 32 random bytes. `product-accesses.accessKeySource` records `app` or `env`.
- A member can renew any member's link, including their own; renewing their own keeps the session of the device in use.
- A member can remove another member but not themself, so the last member cannot be removed. Leaving voluntarily and deleting the Household (ADR-0003) stay deferred.
- A Household has at most 6 active members, and active member names are unique ignoring case and accents. This cap is a private-release limit, not part of ADR-0003.
- Build-time provisioning is a bootstrap: it creates the Household and listed members that never existed, never ends a membership, never re-creates a removed member, and rotates only `env` keys when the secret changes.

## Consequences

The access key is still stored readable next to its password hash, because `/enter/<accessKey>` looks the member up by key; hashing the key is a later hardening step. An access link is a bearer credential: anyone who has it is that member until the link is renewed.
