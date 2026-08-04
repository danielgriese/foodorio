# Foodorio

Foodorio gives a household a curated recipe library and a shared queue of recipes it wants to try. Meal planning is a secondary use of that collection.

## Language

**Household**:
The private ownership boundary shared by one or more people who manage recipes and meal decisions together. Its content remains with the Household when a member leaves and is isolated from every other Household.
_Avoid_: Tenant, workspace, account

**Household member**:
A person who belongs to exactly one Household and has the same authority over its membership, Recipes, and meal decisions as every other Household member.
_Avoid_: User, collaborator

**Household membership**:
One uninterrupted period in which a person belongs to a Household. A person has at most one active membership; an ended membership retains anonymous Former member attribution, and rejoining creates a new membership.

**Household invitation**:
An email-bound, single-use offer to join one Household. Acceptance creates the recipient's login when needed and makes them a Household member immediately.
_Avoid_: Shareable invite link

**Former member**:
The anonymous attribution shown for retained household contributions after their author's membership ends. It does not expose the person's former or current identity.

**Recipe library**:
The household's curated collection of recipes it cares about, regardless of whether they have already been cooked.
_Avoid_: Collection, archive, recipe database

**Recipe**:
A household's current, freely editable copy of cooking instructions initialized from one uniquely identifying Source. It must be workable when captured, but may later become incomplete if externally hosted instructions become unavailable; the household can repair its editable copy.

**Source**:
The origin and uniqueness boundary of a Recipe's cooking instructions. Within a household, recapturing the same Source resolves to the existing Recipe, while a different Source identifies a different Recipe.
_Avoid_: Recipe

**Source snapshot**:
The original recipe data Foodorio was able to extract from a Source during a successful Capture. It remains unchanged as a point of reference while the household freely edits the Recipe, but may not contain externally restricted preparation instructions.
_Avoid_: Recipe, current copy

**Source media**:
Optional externally sourced imagery or video shown through a source-supported reference or embed; Foodorio caches it only when permitted. It is not confidential Household content, and member-uploaded media is outside the first release.
_Avoid_: Household photo, member upload

**Capture**:
An attempt to create a Source snapshot and initialize a Recipe from it through a Capture draft. It succeeds only when a Household member confirms the draft is workable; an unfinished or failed draft is not a Recipe.
_Avoid_: Import

**Capture draft**:
A temporary Household-visible, non-library record of an active Capture that any Household member may complete or discard. Extraction may assess whether it is workable, but it becomes a Recipe only after a Household member confirms it; until then, it does not appear in the Try queue.
_Avoid_: Incomplete Recipe, draft Recipe

**Try queue**:
The unordered shared subset of the recipe library containing Recipes the household finds interesting but has not cooked yet. Household members browse or filter it when choosing something new to cook or add to a meal plan.
_Avoid_: Watchlist, backlog, want-to-cook list

**Recipe folder**:
A household-defined grouping used to organize Recipes independently of their lifecycle. A Recipe can be in a Recipe folder while also remaining in the Try queue.
_Avoid_: Lifecycle state, queue

**Cooked Recipe**:
A Recipe the household has prepared at least once. It remains in the recipe library without needing to be a Favorite, which accommodates recipes worth retaining but not cooking regularly.

**Favorite**:
A Recipe the household currently wants to repeat regularly, whether or not its earlier Cookings were recorded in Foodorio. This judgment can change without altering its Cooking history.
_Avoid_: Liked Recipe

**Discarded Recipe**:
A Recipe the household currently does not want to cook, excluded from active discovery but searchable in the separate Discarded view. It may be discarded before or after cooking and retains all its information; restoration returns a never-cooked Recipe to the Try queue and a previously cooked Recipe to the neutral recipe library.
_Avoid_: Deleted Recipe

**Recipe deletion**:
The permanent removal of a Recipe and its household information, distinct from the reversible judgment expressed by discarding it.
_Avoid_: Discard

**Cooking**:
A dated occurrence of the household preparing a Recipe. Cookings form the Recipe's preparation timeline and determine how often and how recently it was cooked.
_Avoid_: Recipe, cooking note

**Recipe note**:
A Household-member-attributed observation attached to a Recipe rather than to an individual Cooking. It retains a Former member placeholder when its author's membership ends, preserves differing household opinions, and supplements editable recipe fields when the observation does not belong directly in the cooking instructions.
_Avoid_: Cooking note, source correction

**Recipe share**:
A live, read-only view of a household's current Recipe offered outside that household, excluding Recipe notes and Cooking history. It creates no recipient-owned Recipe until explicit import; the imported copy is independent, same-Source imports preserve an existing Recipe, and revocation or deletion ends only future access.
_Avoid_: Shared household Recipe, automatic copy

**Share message**:
An optional message written specifically for the recipients of a Recipe share. It is distinct from the household's private Recipe notes.
_Avoid_: Recipe note
