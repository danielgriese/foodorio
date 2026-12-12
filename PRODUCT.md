# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary:** Household members. A Household is one or more people who manage recipes and meal decisions together. Every member has the same authority.
- **Reach for the next 6 to 12 months:** the owner's Household first, then a few invited Households that the operator provisions by hand. No public sign-up.
- **The three moments that matter most:**
  1. **Capture on the phone.** A member sees a recipe on Instagram, a recipe website, Cookidoo, or a book page, and saves it in seconds.
  2. **Decide what to cook.** A member browses the Try queue and the Recipe library to pick a meal.
  3. **Cook at the stove.** A member follows cook mode with busy or messy hands, with the phone propped up.
- Meal planning (Planned Recipes on dates) is a secondary use.

## Product Purpose

Foodorio gives a Household a curated, private, image-led Recipe library and a shared Try queue of Recipes it wants to cook.

Members capture Recipes from many Sources. Foodorio reads each Capture into ingredients, steps, times, and yield. A member reviews the Capture draft and saves it. Members then search, cook, confirm Cookings, and judge each Recipe (Favorite, Keep, Discard).

Success means the Household completes the loop from save, to cook, to judgment, and returns to the library on its own. The two-week Household validation in `docs/specs/2026-08-13-home-poc-trial-handoff.md` is the current measure. That validation is still pending.

## Positioning

1. **Captures from any Source.** One library holds Recipes from recipe websites, Instagram, Cookidoo, photos of book or magazine pages, pasted text, and Recipes the member writes.
2. **Try queue and judgments.** The loop from save, to cook, to Favorite / Keep / Discard keeps the library curated. The library does not become a pile of unread bookmarks.

## Operating Context

- Members use Foodorio mostly on a phone, as an installed home-screen app.
- Capture starts outside Foodorio: the system share sheet, a pasted link, or the camera.
- Cooking happens in a kitchen: the phone is propped up, hands are wet or dirty, and the member reads from a distance.
- Members sign in with one-time access links. The operator provisions Households and members. Members never see `/admin`.
- Domain terms are defined in `CONTEXT.md`. UI copy uses these terms exactly (Try queue, Recipe library, Capture draft, Source, Cooking, Favorite, Discarded Recipe).

## Capabilities and Constraints

**Confirmed functionality**

- Capture from links, photos, pasted text, and manual entry. A Capture pipeline produces a Capture draft for review.
- Recipe library with search, filters, quick filter chips, and lifecycle views (Try queue, All, Favorites, Discarded).
- Recipe detail with yield scaling. Scaled quantities are estimates. Times and temperatures do not scale.
- Cook mode with large text. Members confirm Cookings and can undo.
- Reversible Recipe judgments: Favorite, Keep, Discard. Discard is not deletion.
- Household page to manage members.
- Share target, so the system share sheet can send links to Foodorio.

**Constraints**

- **Mobile-first at 390px.** The phone is the main device. Desktop is a secondary layout.
- **Installed home-screen app (PWA).** Design work must hold up in standalone display mode, with safe-area insets and no browser chrome.
- **German and English content.** Recipes and Ingredient aliases come in both languages. Layouts must tolerate long German words. The UI language is English today.
- **Household isolation.** The content of one Household is never visible to another Household.
- **Stack:** Next.js 16, embedded Payload 3 on Postgres, client-rendered GraphQL with TanStack Query, shadcn with Base UI, Tailwind.

**Undecided**

- Whether the UI itself gets a German translation.
- Whether Foodorio becomes a public product after the invited-Household stage.
- The status of concepts that `CONTEXT.md` defines but the app may not ship yet: Recipe folders, Use-now ingredients, Pantry staples, Planned Recipes, Recipe shares.

## Brand Commitments

- **Name:** Foodorio.
- **Mark and icons:** `public/icons/` (rendered from the Foodorio mark by a script in `scripts/`).
- **Vocabulary:** the terms in `CONTEXT.md`, including each term's "Avoid" list.
- **Image-led:** Recipe photos carry the product. This is a stated product trait in `README.md`.

## Evidence on Hand

- Screenshots of the current UI: `docs/screenshots/` (mobile and desktop, light and dark).
- Earlier design research: `docs/research/design-brief.md`.
- Capture research per Source: `docs/research/`.
- Architecture decisions: `docs/adr/`.
- Real Recipes exist only inside private Households. No testimonials, usage numbers, press, or pricing exist. Do not invent them.

## Product Principles

1. **Capture must take seconds.** A member saves first and reviews later. Friction at Capture loses the Recipe.
2. **The library stays curated.** Every Recipe moves toward a judgment. Foodorio favors a small library the Household trusts over a large archive.
3. **The Household owns the content.** All members are equal. Content stays with the Household when a member leaves.
4. **The photo leads; the interface stays quiet.** Recipe images carry the appeal. Controls support the images and do not compete with them.
5. **Honest about uncertainty.** Foodorio marks estimates, incomplete Recipes, and uncertain Ingredient matches as such, and lets the member decide.

## Accessibility & Inclusion

- No formal standard is established yet. The owner did not confirm WCAG 2.2 AA as a requirement.
- Known needs from the operating context: text that a member can read at arm's length in cook mode, and touch targets that work with messy hands.
