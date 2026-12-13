# Recipe folders are their own thing, not marked tags

A Household member asked for folders such as "Kids" (Recipes the children like). Recipes already have free-text tags, and the cheapest model was a marked tag: a Household list of folder names, with a Recipe in a folder when its tags contain the name. We decided against it. A Recipe folder is its own record per Household (a name, unique in the Household without regard to case), and each Recipe lists its Recipe folders in a relation that is separate from `tags`.

The reason is who writes each. A Capture writes most tags from the Source, so a marked tag would put a Recipe in "Kids" because a website used the keyword "kids", a rename would have to rewrite the tags of every Recipe, and a member who tidies noisy tags could take a Recipe out of a folder by accident. A Recipe folder holds only what a Household member put there: no rule, no preset, no tag, and no model Estimate fills one. The cost is one migration and one relation more than the marked tag; the screens cost the same in both models.

## Considered options

- **Marked tag:** rejected for the reasons above.
- **Saved filter:** rejected. No filter over course, cuisine, Occasion, diets, or tags can compute "the children like it", and a folder that follows a rule is a different thing from a folder a member fills.

## Consequences

- A Recipe folder can overlap a preset: a folder "Starters" and the course "Starter" are not linked, and the folder does not get a newly captured starter until a member adds it.
- Tags are not migrated into Recipe folders.
