# Foodorio

Foodorio gives a household a curated recipe library and a shared queue of recipes it wants to try. Meal planning is a secondary use of that collection.

## Language

**Household**:
The private ownership boundary shared by one or more people who manage recipes and meal decisions together. Each household's content is isolated so the product can later serve multiple independent households.
_Avoid_: Tenant, workspace, account

**Household member**:
A person who belongs to a household and participates in its recipe and meal decisions.
_Avoid_: User, collaborator

**Recipe library**:
The household's curated collection of recipes it cares about, regardless of whether they have already been cooked.
_Avoid_: Collection, archive, recipe database

**Try queue**:
The shared subset of the recipe library that the household intends to cook for the first time.
_Avoid_: Watchlist, backlog, want-to-cook list
