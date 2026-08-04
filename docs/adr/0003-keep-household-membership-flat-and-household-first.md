# Keep household membership flat and household-first

Foodorio models one uninterrupted Household membership separately from a person's passwordless login, permits at most one active membership per person, and gives every active member identical authority. This is the smallest model that supports independent private Households, retained anonymous contribution history, and future membership changes without introducing roles, Household switching, or SaaS administration.

## Decision

- A person creates an unnamed Household through an email magic link; Household creation and their first membership happen atomically. A required, self-managed display name identifies them to active Household Members.
- A person may have no active membership after leaving or removal. Their next login offers Household creation, while a Household invitation offers joining. A person with an active membership cannot accept another Household's invitation.
- Any member may send, revoke, or resend an email-bound Household invitation. It is single-use, expires after seven days, and acceptance through the invited email creates a login when needed and immediately creates the membership. A replacement invalidates any earlier invitation to the same email.
- Households have no required display name or membership cap. Active members can see each other's display names and verified email addresses.
- There are no Owner, Admin, or ordinary Member roles. Any member may invite or remove members and manage all Household-owned content.
- Removing another member requires an explicit confirmation naming the person and cuts off access immediately without the removed person's approval. Every request revalidates active membership rather than trusting an existing session.
- A member may leave voluntarily unless they are the last member. The last member must invite someone else or explicitly delete the Household.
- Any member may delete the entire Household without another member's approval after a separate, high-friction confirmation of permanent data loss.
- Recipes, notes, Cookings, and other contributions belong to the Household and remain when membership ends. Their attribution becomes the anonymous **Former member** placeholder. Rejoining creates a new membership and does not relink earlier contributions.
- Deleting a personal login first ends its active membership under the same rules. A removed person keeps their login and may create or join another Household.
- One Household settings screen lists active members and pending invitations and provides invite, revoke/resend, remove, leave, and delete actions.

## Deferred

Household roles, ownership transfer, naming, switching, audit history, membership-change notification emails, and self-service recovery after losing access to the sole member's email are later-release concerns. The first release provides email only for passwordless authentication and Household invitations; direct operator intervention is the only possible recovery path for an inaccessible sole-member Household.

Household-owned data isolation and the deliberate public treatment of cached Source media are defined in ADR-0002.
