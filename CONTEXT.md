# Foodorio

Foodorio gives a household a curated recipe library and a shared queue of recipes it wants to try. Meal planning is a secondary use of that collection. A Wine collection with its Cellar sits beside the recipe library.

## Language

The German interface words for these terms are in the glossary of [`docs/i18n.md`](docs/i18n.md).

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

**Share token**:
A Household member's personal, revocable credential with which an iPhone Shortcut starts a Capture from a shared link for that member's Household. It cannot sign anyone in, read Recipes, or change anything else. A member has at most one; Foodorio shows it once when it is created and keeps only its hash.
_Avoid_: Access key, access link, API key, password

**Former member**:
The anonymous attribution shown for retained household contributions after their author's membership ends. It does not expose the person's former or current identity.

**Recipe library**:
The household's curated collection of recipes it cares about, regardless of whether they have already been cooked.
_Avoid_: Collection, archive, recipe database

**Recipe**:
A household's current, freely editable copy of cooking instructions initialized from one uniquely identifying Source. It needs a title and either ingredients, steps, or a Source link; a Recipe with neither ingredients nor steps is kept as only a link to its Source until a later Capture or an edit fills it. It may also become incomplete if externally hosted instructions become unavailable; the household can repair its editable copy.

**Recipe yield**:
The number of servings or portions represented by a Recipe's current ingredient quantities. A Household member may choose another target yield when evaluating or cooking it; scaled ingredient quantities are estimates and do not imply that instructions, temperatures, vessel sizes, or cooking times scale with them.
_Avoid_: Household size

**Ingredient**:
The Foodorio-owned canonical food identity shared across Households and referenced by Recipe ingredients, filters, Use-now ingredients, and Pantry staples. Its identity is independent of external catalogs; form, preparation, and state may qualify it, while distinct foods and possible substitutes remain separate Ingredients.
_Avoid_: Raw ingredient text, inventory item, substitute

**Ingredient catalog**:
The Foodorio-maintained shared set of Ingredients and approved Ingredient aliases. It starts with the foods Foodorio needs and grows only through centrally managed changes, never directly through Household activity.
_Avoid_: External taxonomy, household ingredient list

**Ingredient alias**:
An approved, language-specific expression that deterministically denotes an Ingredient. Suggested or household-confirmed wording does not become a shared Ingredient alias until Foodorio approves it.
_Avoid_: Matching candidate, raw ingredient text

**Ingredient qualifier**:
A form, preparation, or state attached to a Recipe ingredient without changing the Ingredient it references. A separately obtained processed product or distinct food remains its own Ingredient.
_Avoid_: Ingredient, substitute

**Recipe ingredient**:
An ingredient entry in a Recipe that preserves its original wording, quantity, unit, and qualifiers while referencing an Ingredient when the identity can be established confidently: by an approved Ingredient alias, or by a confident model pick from the catalog. An uncertain identity remains unmapped and may be shown as a suggestion, and an unknown one remains unmapped; a Household member may confirm or change its mapping for that entry without changing the shared catalog.
_Avoid_: Ingredient, Pantry staple

**Preparation time**:
The optional duration of the hands-on preparation a Recipe needs before cooking. It is distinct from the Recipe's elapsed Total time.
_Avoid_: Total effort, Total time

**Cooking time**:
The optional duration for which a Recipe is being cooked, whether or not that cooking needs continuous attention. It excludes preparation but may include passive cooking such as baking or simmering.
_Avoid_: Hands-on time, Cooking

**Total time**:
The optional elapsed duration from starting a Recipe until it is ready, including preparation, cooking, and any waiting represented by the Recipe. It does not scale when a member chooses another target Recipe yield.
_Avoid_: Total effort, Preparation time

**Estimate**:
A value for a Recipe's servings, Preparation time, Cooking time, Total time, difficulty, Occasion, course, cuisine, or diets that Foodorio inferred at Capture because the Source did not state it, or a value for a Wine's Wine style, Wine grapes and their shares, region, country, or appellation that Foodorio inferred or looked up because the label did not print it. It is a good-sense guess from the ingredients, their amounts, and the method, never an invented ingredient, amount, or step; a value the Source states always wins, and content without ingredients or steps gets none. A Recipe and its Capture draft keep one list of the fields that hold Estimates, and Foodorio shows them with a quiet marker. When a Household member saves a changed value, that value is theirs and no longer an Estimate.
_Avoid_: Guess, default, suggestion (for these fields), hallucination

**Occasion**:
The optional preset that says when a Recipe suits the Household's week: Weekday (quick and easy, for when time is short), Weekend (takes time, for example a four-hour stew), or Dinner party (menu-worthy, for guests). Foodorio infers it at Capture as an Estimate; a Household member may change it.
_Avoid_: Meal type, course, effort level

**Source**:
The origin and uniqueness boundary of a Recipe's cooking instructions. Within a household, recapturing the same Source resolves to the existing Recipe, while a different Source identifies a different Recipe.
_Avoid_: Recipe

**Discovery Source**:
A Source where a Household member found a Recipe whose cooking instructions come from another Source, for example the Instagram post that points to the creator's website page. A Recipe has one Source and may have Discovery Sources; each belongs to at most one Recipe, and recapturing it resolves to that Recipe. A Discovery Source gets no Source snapshot.
_Avoid_: Second Source, secondary Source, origin

**Creator website**:
The website where a creator publishes full recipes, remembered per creator handle for a Household so that later Captures from the same creator search there directly. Foodorio learns it from a successful search or from a Household member, and a member's entry wins.
_Avoid_: Bio link, link in bio

**Source snapshot**:
The original recipe data Foodorio was able to extract from a Source during a successful Capture. It remains unchanged as a point of reference while the household freely edits the Recipe, but may not contain externally restricted preparation instructions.
_Avoid_: Recipe, current copy

**Source media**:
Optional externally sourced imagery or video shown through a source-supported reference or embed; Foodorio caches it only when permitted. It is not confidential Household content, and member-uploaded media is outside the first release.
_Avoid_: Household photo, member upload

**Stored video**:
Foodorio's own copy of a public Instagram post's video file, kept on the post's Source for the Household's private use. Foodorio plays it in its own player and a Household member may take a frame of it as the Recipe image. It comes only from the file Instagram's public embed page offers; when Instagram offers none, the Source has no Stored video and Instagram's embed plays instead, unless the embed shows only a link (a reel with licensed music): then Foodorio offers "Watch on Instagram". It is deleted with its Recipe or Source.
_Avoid_: Download, video cache, Source media

**Capture**:
An attempt to create a Source snapshot and initialize a Recipe from it through a Capture draft. It succeeds only when a Household member confirms the draft; an unfinished or failed draft is not a Recipe. Partial content (ingredients only, steps only) is kept with a warning that names what is missing, and a draft with no content can be confirmed as a link to its Source. When an Instagram caption points elsewhere, the Capture follows the link to the Recipe on the Creator website within a fixed budget; it picks a page by itself only when the page's Recipe name matches the dish, and otherwise lets the member pick. A server Capture never reads a Recipe behind a paywall or an email sign-up.
_Avoid_: Import

**Capture draft**:
A temporary Household-visible, non-library record of an active Capture that any Household member may complete or discard. Extraction may assess whether it is workable, but it becomes a Recipe only after a Household member confirms it; until then, it does not appear in the Try queue.
_Avoid_: Incomplete Recipe, draft Recipe

**Try queue**:
The shared subset of the recipe library containing Recipes the household finds interesting but has not cooked yet. It has no fixed order; by default it shows Matches and Recipes with Cook-soon votes first. Household members browse or filter it when choosing something new to cook or add to the Meal plan.
_Avoid_: Watchlist, backlog, want-to-cook list

**Recipe folder**:
A flat grouping that a Household makes to find Recipes again under a name of its own, for a reason no preset says, for example "Kids" for Recipes the children like. A Recipe is in a Recipe folder only because a Household member put it there; Foodorio never fills one from tags, presets, or a guess. A Recipe may be in several Recipe folders, and a Recipe folder does not change whether the Recipe is in the Try queue, a Favorite, or Discarded. Every Household member sees and may change every Recipe folder.
_Avoid_: Collection, tag, category, list, lifecycle state, queue

**Use-now ingredients**:
The ingredients a Household member currently wants to use as the starting point for Recipe suggestions. They are intentionally incomplete and do not claim to describe everything available in the household.
_Avoid_: Fridge inventory, available ingredients

**Pantry staple**:
An ingredient a Household currently chooses to treat as normally available when judging whether a Recipe can be cooked. It is an assumption rather than tracked stock and may be enabled or disabled as the household's habits or seasons change.
_Avoid_: Inventory item, ingredient in stock

**Missing ingredient**:
A Recipe ingredient not covered by the current Use-now ingredients or the Household's enabled Pantry staples. Foodorio shows it as needed and leaves the Household member to decide whether it can be omitted or substituted.
_Avoid_: Required purchase, unavailable ingredient

**Ingredient shortfall**:
A matched Recipe ingredient whose member-stated available quantity is lower than the Recipe's required quantity. It remains distinct from a Missing ingredient but counts as an unresolved gap when judging whether the Recipe can be cooked.
_Avoid_: Missing ingredient

**Ingredient match**:
A high-confidence equivalence between a Recipe ingredient and a Use-now ingredient or Pantry staple despite differences such as wording, quantity, or preparation. An uncertain form or equivalence is a Possible ingredient match and remains a Missing ingredient unless a Household member accepts it for the current suggestion session.
_Avoid_: Substitution, related ingredient

**Recipe feasibility**:
The current suggestion session's estimate of how readily the Household can cook a Recipe from its Use-now ingredients and enabled Pantry staples. It orders suggestions and explains ingredient gaps but does not guarantee that everything needed is available.
_Avoid_: Recipe eligibility, ingredient availability

**Cooked Recipe**:
A Recipe the household has prepared at least once. It remains in the recipe library without needing to be a Favorite, which accommodates recipes worth retaining but not cooking regularly.

**Favorite**:
A Recipe the household currently wants to repeat regularly, whether or not its earlier Cookings were recorded in Foodorio. This judgment can change without altering its Cooking history.
_Avoid_: Liked Recipe

**Cook-soon vote**:
One Household member's removable statement that they want the Household to cook a Recipe soon. A member has at most one per Recipe that is not discarded, and every member sees who voted. It is independent of the Favorite judgment, which says the Household wants to repeat a Recipe. A Cooking of the Recipe ends all its Cook-soon votes; time and planning do not.
_Avoid_: Like, plus-one, upvote, Favorite

**Match**:
A Recipe with Cook-soon votes from two or more Household members. Matches come first wherever Recipes are ordered by how much the Household wants them.
_Avoid_: Highlight, both-want

**Cook-soon list**:
The Recipes that currently carry at least one Cook-soon vote, Matches first, whether or not they were cooked before. It is the Household's loose "soon, no day yet" shortlist and the usual starting point for the Meal plan.
_Avoid_: Shortlist, this-week bucket, Try queue

**Quick picks**:
A short deck of Recipes one Household member answers alone, one card at a time, with "Cook soon" or "Not now". It shows the other members' Cook-soon votes first so Matches form quickly. "Not now" is not a judgment and is not kept by the Household.
_Avoid_: Round, swipe, voting session

**Discarded Recipe**:
A Recipe the household currently does not want to cook, excluded from active discovery but searchable in the separate Discarded view. It may be discarded before or after cooking and retains all its information; restoration returns a never-cooked Recipe to the Try queue and a previously cooked Recipe to the neutral recipe library.
_Avoid_: Deleted Recipe

**Recipe deletion**:
The permanent removal of a Recipe and its household information, distinct from the reversible judgment expressed by discarding it.
_Avoid_: Discard

**Cooking**:
A dated occurrence of the household preparing a Recipe, without member ownership or participant attribution. Cookings form the Recipe's preparation timeline and determine how often and how recently it was cooked.
_Avoid_: Recipe, cooking note

**Planned Recipe**:
A Recipe placed on a specific calendar date for the Household to consider or cook. Multiple Planned Recipes may share a date, so placement expresses an option or intention rather than a commitment. Any Household member may place, move, or remove it; that changes only the plan, not the Recipe, its Cook-soon votes, or its Cooking history. When the Household confirms it was cooked, a Cooking is recorded on the planned date and the Planned Recipe stays in the plan as cooked. A Planned Recipe whose date passed without a Cooking stays until a member moves or removes it.
_Avoid_: Scheduled Cooking, Cooking

**Meal plan**:
The Household's Planned Recipes arranged by calendar date and read one week at a time. It has no meal slots and no undated entries; Recipes wanted soon without a date are the Cook-soon list.
_Avoid_: Cooking schedule, calendar, week bucket

**Recipe note**:
A Household-member-attributed observation attached to a Recipe rather than to an individual Cooking. It retains a Former member placeholder when its author's membership ends, preserves differing household opinions, and supplements editable recipe fields when the observation does not belong directly in the cooking instructions.
_Avoid_: Cooking note, source correction

**Recipe share**:
A live, read-only view of a household's current Recipe offered outside that household, excluding Recipe notes and Cooking history. It creates no recipient-owned Recipe until explicit import; the imported copy is independent, same-Source imports preserve an existing Recipe, and revocation or deletion ends only future access.
_Avoid_: Shared household Recipe, automatic copy

**Wine collection**:
The Household's record of every Wine it cares about: Wines it owns now, Wines it drank and might buy again, and Wines it tasted elsewhere, for example in a restaurant. A Wine stays in the Wine collection when its last Bottle is gone.
_Avoid_: Wine list, cellar (for the whole collection)

**Wine**:
The identity of a wine in a Household's Wine collection: its producer and its name or cuvée, with what is known about it, such as grapes, region, and style. The vintage is not part of a Wine's identity; it belongs to the Bottles and Wine purchases, so the 2019 and the 2021 of one cuvée are one Wine. A Wine may have no Bottles at all. Its identity is its producer and its name; a Wine with no separate name, for example an estate wine, has only its producer, and two Wines with the same producer and the same name, or both without a name, are one Wine. The Household judges a Wine once, as a whole, with its Wine judgment; Household members add Wine notes. A Wine has no Discard: a Wine the Household does not like stays in the Wine collection, so the Household does not buy it again. Wine deletion removes it permanently.
_Avoid_: Bottle, label, vintage, cellar entry

**Wine style**:
The preset that says what kind of wine a Wine is: red, white, rosé, sparkling, sweet, fortified, or orange.
_Avoid_: Colour, type, category

**Grape**:
The Foodorio-owned canonical identity of a grape variety, shared across Households and referenced by Wine grapes. A Grape has one canonical name; other names for the same variety, such as Shiraz for Syrah or Grauburgunder for Pinot Gris, are Grape aliases.
_Avoid_: Variety, cépage, raw grape text

**Grape catalog**:
The Foodorio-maintained shared set of Grapes and approved Grape aliases. Like the Ingredient catalog, it grows only through centrally managed changes, never directly through Household activity.
_Avoid_: Household grape list

**Wine grape**:
A grape entry on a Wine that keeps the name as written and an optional share in percent of the blend, and references a Grape when the identity is clear: by an approved Grape alias or a confident model pick. An unknown grape, for example a new PIWI variety, stays unmapped and shows under its written name. The shares need not add up to 100; a share printed on the label is the label's, a looked-up share is an Estimate.
_Avoid_: Grape (for the entry), blend component

**Wine judgment**:
The Household's one current verdict on a Wine: Unrated, Not for us, Good, or Favorite. Favorite means the Household wants the Wine again and again. A rating from outside Foodorio is never a Wine judgment, and Foodorio does not keep one.
_Avoid_: Rating, score, stars, Favorite flag

**Wine note**:
A Household-member-attributed observation about a Wine, which may name a vintage, a date, and a place, for example the restaurant where the Household drank it. A Wine the Household tasted elsewhere is a Wine with Wine notes and no Bottles. Like a Recipe note, it keeps a Former member placeholder when its author's membership ends.
_Avoid_: Tasting, review, tasting note (as a separate record)

**Bottle**:
One physical bottle of a Wine, of a known or unknown vintage, that the Household owns or owned. A Bottle is in the Cellar until a Household member takes it out, whether the Household drank it, gave it away, or poured it away; Foodorio records no reason. It then stays in the Wine's history.
_Avoid_: Wine, stock, inventory item

**Cellar**:
The Household's Bottles that are not yet taken out, wherever they are stored. It answers "what wine do we have at home". It is one place: Foodorio does not track where in the home a Bottle lies.
_Avoid_: Wine collection, inventory, stock

**Wine purchase**:
One buying of Bottles of one Wine: the number of Bottles, and, when known, the date, the Shop, the price per Bottle, and the vintage. A gift is a Wine purchase without a Shop or a price. Changing or deleting a Wine purchase changes its Bottles that are still in the Cellar, never those already taken out. Recording it adds that number of Bottles to the Cellar, and it answers "where did we buy this, and for how much" when the Household wants to buy the Wine again.
_Avoid_: Order, receipt

**Shop**:
A place where the Household buys Wine, online or in person, for example a wine merchant or a wine app. It is a reusable name within one Household, with an optional web link.
_Avoid_: Store, vendor, merchant (as the term)

**Wine Capture**:
A Household member's attempt to add a Wine from photos of its label: the front, and optionally the back. Foodorio reads the label and looks the Wine up, and the member confirms the producer and the name, picks an existing Wine when Foodorio finds a likely one, and says whether the Household bought the Bottles, is drinking the Wine now, or only keeps it. A Wine Capture has no draft: it ends when the member saves or leaves, and only a save changes the Wine collection.
_Avoid_: Capture (which makes a Recipe), label scan, import

**Share message**:
An optional message written specifically for the recipients of a Recipe share. It is distinct from the household's private Recipe notes.
_Avoid_: Recipe note
