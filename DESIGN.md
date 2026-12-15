---
name: Foodorio
description: A private, image-led Recipe library and Try queue for one Household.
colors:
  olive: "oklch(0.43 0.075 115)"
  olive-ink: "oklch(0.99 0.006 80)"
  olive-tint: "oklch(0.93 0.035 105)"
  olive-tint-ink: "oklch(0.33 0.06 115)"
  saffron: "oklch(0.84 0.13 85)"
  saffron-ink: "oklch(0.28 0.05 60)"
  herb-green: "oklch(0.52 0.13 150)"
  chili-red: "oklch(0.53 0.2 27)"
  warm-paper: "oklch(0.982 0.007 80)"
  card-white: "oklch(1 0 0)"
  oat: "oklch(0.948 0.014 78)"
  espresso: "oklch(0.23 0.022 50)"
  driftwood: "oklch(0.48 0.025 55)"
  linen-line: "oklch(0.905 0.014 75)"
  field-line: "oklch(0.88 0.016 75)"
typography:
  display:
    fontFamily: "Fraunces, ui-serif, Georgia, serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: "36px"
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Fraunces, ui-serif, Georgia, serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: "32px"
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Fraunces, ui-serif, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: "1.75rem"
  card-title:
    fontFamily: "Inter, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: "20px"
  body:
    fontFamily: "Inter, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: "1.5rem"
  body-sm:
    fontFamily: "Inter, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.25rem"
  step:
    fontFamily: "Inter, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: "1.75rem"
  meta:
    fontFamily: "Inter, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "18px"
  label:
    fontFamily: "Inter, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: "1rem"
  tab-label:
    fontFamily: "Inter, sans-serif"
    fontSize: "11px"
    fontWeight: 500
rounded:
  sm: "9.6px"
  md: "12.8px"
  lg: "16px"
  xl: "22.4px"
  2xl: "28.8px"
  3xl: "35.2px"
  full: "9999px"
spacing:
  page-x: "16px"
  page-x-sm: "24px"
  page-x-lg: "40px"
  card-gap: "10px"
  chip-gap: "8px"
  touch: "44px"
components:
  button-primary:
    backgroundColor: "{colors.olive}"
    textColor: "{colors.olive-ink}"
    typography: "{typography.card-title}"
    rounded: "{rounded.xl}"
    padding: "0 20px"
    height: "48px"
  button-touch:
    backgroundColor: "{colors.olive}"
    textColor: "{colors.olive-ink}"
    typography: "{typography.body-sm}"
    rounded: "12px"
    padding: "0 16px"
    height: "44px"
  button-outline:
    backgroundColor: "{colors.warm-paper}"
    textColor: "{colors.espresso}"
    rounded: "12px"
    height: "44px"
  capture-button:
    backgroundColor: "{colors.olive}"
    textColor: "{colors.olive-ink}"
    rounded: "{rounded.full}"
    size: "56px"
  chip:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.espresso}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.full}"
    padding: "0 14px"
    height: "36px"
  chip-active:
    backgroundColor: "{colors.olive-tint}"
    textColor: "{colors.olive-tint-ink}"
  recipe-card-image:
    rounded: "{rounded.2xl}"
  new-marker:
    backgroundColor: "{colors.saffron}"
    textColor: "{colors.saffron-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.espresso}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "4px 10px"
  tab-active-pill:
    backgroundColor: "{colors.olive-tint}"
    textColor: "{colors.olive-tint-ink}"
    rounded: "{rounded.full}"
    height: "28px"
    width: "48px"
---

# Design System: Foodorio

<!-- Scanned from code on 2026-12-12. Accent changed from terracotta to olive on 2026-12-12, after an aubergine trial that read as pink. Source of truth for values: src/app/(frontend)/globals.css. -->

## Overview

**Creative North Star: "The Market Stall"**

A market stall puts the produce in front and keeps the stall itself plain. Foodorio does the same. Recipe photos carry almost all the color. The interface around the photos is warm paper, dark ink, and one accent color. A member sees food first and controls second.

The mood is warm, appetising, and calm. Serif headings (Fraunces) give the feeling of a cookbook. Inter does the working text. Surfaces are soft and layered: generous radii, thin warm shadows, and blur on the bars that stay on screen.

**Status of the palette.** The owner chose the Olive accent on 2026-12-12. It replaced the terracotta of the first iteration. An aubergine accent was tried and rejected the same day: its light versions (tints, the dark theme) read as pink. The logo and the home-screen icons use the same Olive tile (`#4f5420` in `scripts/generate-icons.mjs`).

The user flow follows established recipe apps on purpose: image cards, quick filter chips, a filter sheet, a sticky primary action. The owner named Cookidoo as a good flow reference. The look must stay Foodorio's own.

**Confirmed visual rejections**

- A Cookidoo look-alike in color or styling. The flow may be similar. The look may not.
- A food-delivery app: loud brand color, promo banners, badges that shout.
- A generic SaaS dashboard: grey cards, dense tables, small text, no photos.

**Key Characteristics:**

- Photos lead. Image tiles use a 4:5 ratio in grids and rails, and 4:3 on wide cards.
- One accent color. The accent marks the primary action and the Favorite state.
- Serif for headings, sans-serif for everything a member reads while they work.
- Round, soft shapes. Pills for chips and tags. Large radii for cards and sheets.
- Mobile-first chrome: a bottom tab bar with a raised Capture button, and sticky action bars.
- Light and dark themes both exist. The theme follows the system setting.

## Colors

Warm paper neutrals with a slight yellow-brown tint, plus one olive accent. Every neutral has hue 50 to 80, so no surface looks cold grey. Olive is a dark, low-chroma yellow-green (olive oil, bay leaf). Its light versions turn sage, not pink.

### Primary

- **Olive** (`oklch(0.43 0.075 115)`, dark theme `oklch(0.72 0.09 115)`): the primary action (Capture button, "Confirm cooked"), the filled Favorite heart, text links such as "See all", the count badge, and the logo tile.
- **Olive Ink** (`oklch(0.99 0.006 80)`): text and icons on Olive.

### Secondary

- **Olive Tint** (`oklch(0.93 0.035 105)`): the selected state. Active chips, the active tab pill, the active sidebar item, the member avatar, and the Capture drafts banner.
- **Olive Tint Ink** (`oklch(0.33 0.06 115)`): text on Olive Tint.

### Tertiary

- **Saffron** (`oklch(0.84 0.13 85)`): the "New" marker on a Recipe another member added, and the leaf in the logo. Use it for nothing else.
- **Herb Green** (`oklch(0.52 0.13 150)`): success and done. A confirmed Cooking, a ticked ingredient, and diet tags (at 12% opacity as a tag background).
- **Chili Red** (`oklch(0.53 0.2 27)`): destructive actions and errors only. Destructive buttons use it at 10% opacity as a background, with Chili Red text.

### Neutral

- **Warm Paper** (`oklch(0.982 0.007 80)`): the page background.
- **Card White** (`oklch(1 0 0)`): cards, popovers, inactive chips, and the stat row.
- **Oat** (`oklch(0.948 0.014 78)`): secondary and muted surfaces. Neutral tags, the judgment control track, skeletons, and image placeholders.
- **Espresso** (`oklch(0.23 0.022 50)`): primary text.
- **Driftwood** (`oklch(0.48 0.025 55)`): secondary text, meta lines, and inactive tab labels.
- **Linen Line** (`oklch(0.905 0.014 75)`): borders and dividers.
- **Field Line** (`oklch(0.88 0.016 75)`): input borders, one step darker than Linen Line.

Dark theme: the same roles on a warm near-black (`oklch(0.175 0.012 50)`). Borders become white at 10% opacity. See `.dark` in `globals.css` for all values.

### Named Rules

**The One Accent Rule.** Only one saturated color acts as the brand accent on a screen. Saffron, Herb Green, and Chili Red each have one fixed meaning (new, done, danger) and never decorate.

**The Photo Owns the Color Rule.** No colored surface competes with a Recipe photo. Surfaces next to photos stay neutral.

## Typography

**Display font:** Fraunces (variable, with the `opsz` and `SOFT` axes), fallback `ui-serif, Georgia, serif`. A soft, warm serif. It gives headings the voice of a cookbook.

**Body font:** Inter, fallback system sans-serif. Neutral and very legible at small sizes.

**Mono font:** the system monospace stack. No product screen depends on it.

### Hierarchy

- **Display** (Fraunces 600, 30px / 36px, tracking -0.025em; 36px at `sm`, 48px at `lg`): the Recipe title on the detail screen.
- **Headline** (Fraunces 600, 26px / 32px, fluid down to 20px on narrow phones, tracking -0.025em; 36px at `lg`): the page title in the sticky page header. One per screen.
- **Title** (Fraunces 600, 20px / 28px): section and rail headings such as "Up next to try" and "Ingredients". This is the most frequent heading style.
- **Card title** (Inter 600, 15px / 20px, max two lines): Recipe titles on cards, and the label of large buttons.
- **Body** (Inter 400, 16px / 24px): descriptions, steps, and form inputs. Inputs stay at 16px on mobile so iOS does not zoom.
- **Step** (Inter 400, 17px / 28px; 20px / 36px in cook mode): the text of a Recipe step on the detail screen.
- **Body small** (Inter 400 or 500, 14px / 20px): the default control text. Chips, buttons, and list rows.
- **Meta** (Inter 400, 13px / 18px, Driftwood): the secondary line on a Recipe card.
- **Label** (Inter 500, 12px / 16px): tags, time chips, and eyebrows. Eyebrows and stat captions are uppercase with wide tracking.
- **Tab label** (Inter 500, 11px): the bottom tab bar only.

All `h1` to `h3` elements use `text-wrap: balance`. Numbers in counts use `tabular-nums`.

### Named Rules

**The Serif Speaks, the Sans Works Rule.** Fraunces is for titles and headings. Anything a member taps or reads as an instruction uses Inter. The two exceptions are the avatar initial and the letter in an image placeholder.

## Layout

- **Mobile-first.** The base layout targets a 390px viewport.
- **Page gutters:** 16px, then 24px from 640px, then 40px from 1024px (`PAGE_X` in `src/components/page-layout.tsx`).
- **Page width:** max 1280px (`max-w-7xl`), centered. Reading columns such as forms use 768px (`max-w-3xl`).
- **App shell:**
  - Below 1024px: a fixed bottom tab bar with four tabs and a raised center Capture button. Content gets bottom padding of 72px plus the safe-area inset.
  - From 1024px: a sticky left sidebar, 272px wide (`17rem`), replaces the tab bar.
  - On the Recipe detail screen, a sticky action bar replaces the tab bar.
- **Page header:** sticky, min-height 56px (80px from 1024px), with the safe-area inset on top.
- **Recipe grid:** 2 columns at 390px, 3 from 640px, 4 from 1280px, 5 from 1536px. The column gap is 12px (16px from 640px) and the row gap is 24px.
- **Rails:** horizontal scroll with snap. Rail cards are 160px wide (192px from 640px). Wide cards are 78vw, max 320px. The scrollbar is hidden. The rail bleeds to the screen edge with negative margins.
- **Spacing rhythm:** the Tailwind 4px scale. Common steps are 8px between chips, 10px inside a card, and 12px to 24px between blocks.
- **Touch targets:** at least 44px. Small visual controls get a larger hit area (the 32px heart sits in a 44px button).
- **Safe areas:** `pt-safe` and `pb-safe` utilities apply `env(safe-area-inset-*)`. The viewport uses `viewport-fit=cover`.

## Elevation & Depth

Soft and layered. Shadows are thin, warm (tinted with Espresso, not black), and few. Three shadow tokens cover almost every case.

### Shadow Vocabulary

- **`shadow-card`** (`0 1px 2px oklch(0.3 0.03 50 / 7%), 0 2px 8px -4px oklch(0.3 0.03 50 / 10%)`): the resting shadow on image tiles and white cards. It is the most used shadow.
- **`shadow-raised`** (`0 10px 30px -10px oklch(0.3 0.03 50 / 28%)`): the Capture button only (tab bar and sidebar).
- **`shadow-bar`** (`0 -10px 30px -16px oklch(0.3 0.03 50 / 30%)`): an upward shadow on bars fixed to the bottom edge.
- **Sheets** use the default Tailwind `shadow-lg` over a 10% black backdrop with a slight blur.

In the dark theme, shadows become 1px light outlines (white at 6% to 8% opacity). Depth comes from surface lightness: background, then card, then popover.

### Glass

- Sticky chrome (page header, tab bar, action bar) uses the background at 90% to 92% opacity with `backdrop-blur-xl`.
- Controls on top of a photo (heart, time chip, back button) use black at 35% to 45% opacity with `backdrop-blur-md` and white content.

### Named Rules

**The One Raised Thing Rule.** Only the Capture button uses `shadow-raised`. If a second element looks as raised as the Capture button, lower that element.

## Shapes

- **Base radius:** 16px (`--radius: 1rem`). All other radii derive from it.
- **Pills (9999px):** chips, tags, badges, the search field, icon buttons, the tab pill, and the Capture button. The pill is the most common shape.
- **28.8px (`rounded-2xl`):** Recipe image tiles and standard cards.
- **35.2px (`rounded-3xl`):** large containers. Bottom sheets (top corners), the content sheet that overlaps the detail hero, and feature panels.
- **22.4px (`rounded-xl`):** large buttons and sidebar items.
- **12px:** standard buttons (`min(var(--radius-md), 12px)`).
- **16px (`rounded-lg`):** inputs.
- **Borders:** 1px Linen Line. Image tiles add a 1px ring of black at 5% opacity, so pale photos keep an edge on the paper background.
- **Overlap:** on the detail screen, the content sheet moves 24px up over the hero photo.
- **Browser surfaces:** text selection uses the accent at 24% opacity. The caret and native form controls use the accent (`accent-color`, `caret-color`).
- **Icons:** Lucide, outline style, stroke 1.75 (2.25 when active). The Favorite heart fills when active.

## Components

### Buttons

Quiet by default, with one clear primary per screen.

- **Primary** (Olive background, Olive Ink text): hover lowers the background to 80% opacity. Press moves the button down 1px.
- **Outline** (Warm Paper background, Linen Line border), **Secondary** (Oat background), **Ghost** (transparent; Oat on hover).
- **Destructive:** Chili Red text on a 10% Chili Red background. Never a solid red button.
- **Sizes:** the desktop default is 32px high. Mobile screens use `touch` (44px high, 16px padding) and `xl` (48px high, 22.4px radius, 15px semibold) for the main action. Icon buttons on mobile use `icon-touch` (44px circle).
- **Focus:** a 3px ring in the ring color at 50% opacity, plus a ring-colored border.
- **Disabled:** 50% opacity, no pointer events.

### Capture button (signature)

A 56px Olive circle with a white plus icon. It sits in the center of the tab bar and rises 20px above the bar. It has a 4px ring in the background color and `shadow-raised`. Press scales it to 95%. In the sidebar, it becomes a 48px-high full-width button with the label "Capture a recipe".

### Chips

- **View switch** (single choice, "which list"): one Oat pill with two parts, 32px high inside a 2px inset, 14px medium text, each part with a count. The active part is Espresso with Warm Paper text. The parts are Try queue and All Recipes; a chevron on the second part opens Favorites, Cooked recently and Discarded, and the active one takes that part's label. Only the library header uses it (`ViewSwitch` in `src/components/library/library-header-controls.tsx`).
- **Filter chip** (toggle, many can be on): 36px high pill, 14px horizontal padding, 14px medium text, with a count in Driftwood. Inactive: Card White with a Linen Line border. Active: Olive Tint with an Olive border at 45% opacity. The folder chip and the Cook soon toggle share this style through `filterChipClass` in `src/components/library/library-header-controls.tsx`.
- **Library header:** one row under the search: the view switch, then the folder chip. The Cook soon toggle sits in the result line, left of the sort menu, because it narrows the list below. Facet filters live only in the filter sheet.
- **Tag:** 28px high pill, 12px semibold. Neutral tags use Oat. Diet tags use Herb Green text on a 12% Herb Green background.
- **Badge:** 20px high pill, 12px medium (the shadcn `Badge`).
- **Count badge:** a Olive pill with white tabular numbers, min 20px.

### Recipe card (signature)

- An image tile on top (4:5, 28.8px radius, `shadow-card`), then the title (two lines max) and one meta line (Source or "Cooked 3 days ago").
- The text sits below the image, not on it.
- On the image: a time chip bottom-left (glass, 60% black so its white text keeps 4.5:1), the Favorite heart top-right (glass; white with a Olive heart when active), and one marker top-left: "Today" (Olive, for a Recipe planned today) or "New" (Saffron).
- The whole card is one link. The heart is the only nested control.
- Hover lifts the image 2px over 200ms.
- A Discarded Recipe shows the image in greyscale at 60% opacity, with a "Discarded" label.
- A Recipe with no photo shows a tinted placeholder with the first letter in Fraunces.

### Inputs

- 16px radius, 1px Field Line border, Warm Paper background, 16px text on mobile. On Card White panels the field reads as a soft inset; on Warm Paper the border marks it.
- 44px high on phones (the touch size), 32px from 768px. A screen that needs a taller field sets its own height.
- Focus: ring-colored border plus a 3px ring at 50% opacity.
- Error: Chili Red border plus a 3px Chili Red ring at 20% opacity.
- The Home search field is a taller pill on Card White, with the voice filter inside it on the right. Both open the Recipe library.

### Home

- Food first: the search, then rails. The first rail is "Cook soon" when it has Recipes, else the Try queue. Today's Planned Recipes lead that rail with the "Today" marker.
- No banners above the food. Capture drafts show as the count on the Captures tab; a missed plan shows on the Plan tab.
- Quick picks is a quiet text link under the "Cook soon" heading. Only when that list is empty does it become the action of the empty panel.
- From 1024px a rail is one grid row (5 cards, or 3 wide cards) and "See all" leads to the rest; below it scrolls sideways.

### Navigation

- **Bottom tab bar:** glass background, top border, `shadow-bar`. Each tab is an icon over an 11px label. The active tab shows a Olive Tint pill (48px by 28px) behind the icon and Espresso text.
- **Sidebar** (from 1024px): items are 44px high with a 22.4px radius. The active item uses Olive Tint.
- **Page header:** glass background, Headline title, optional uppercase eyebrow, actions on the right.

### Stat row

A Card White card on the Recipe screen with the times, the yield, and the difficulty (`MetaRow` in `src/components/recipe-detail-app.tsx`). Cells with no value do not render.

- **Three to five values:** a full-width row of equal cells. Each cell stacks the icon, the value, and an uppercase label.
- **One or two values:** the card hugs its content and aligns left. Each cell puts the icon beside the value and the label. A full-width card with one small cell looks empty.

### Back link

A text link in the accent color with a Lucide arrow icon, 14px medium, and a 44px touch target (`BackLink` in `src/components/page-layout.tsx`). Use it on screens that have no page header. Never type an arrow character as the icon.

### Sheets

Bottom sheets carry Capture and filters on mobile. Top corners use the 35.2px radius. Max height is 92dvh. The sheet enters with a 40px slide and a fade over 200ms. From 640px, the Capture sheet floats 24px above the bottom edge with all corners rounded.

### Sticky action bar

On the Recipe detail screen, a glass bar fixed to the bottom holds the full-width "Confirm cooked" button. From 1024px, the bar becomes a normal card in the page flow.

### Quick picks card stack

The one gesture screen (`src/components/quick-picks-deck.tsx`, with the `motion` library).

- The top card follows a horizontal drag, with 15% of the vertical movement. It tilts up to 8 degrees around its bottom edge.
- While it moves, a stamp grows on the card: "Cook soon" in Olive on the left, "Not now" in Espresso on the right.
- A release past 110px, or a flick faster than 600px/s that moved 30px, answers the card. A shorter drag springs back.
- The card flies out over 300ms. The next card waits under it at 95% scale, 12px lower, and grows to full size as the top card leaves.
- The buttons and the arrow keys run the same fly-out. The buttons stay the accessible path.
- The card uses `touch-action: pan-y`, so a vertical drag scrolls the page.

### Motion

- Transitions are short: 100ms to 200ms, mostly color changes. The Quick picks fly-out (300ms) is the one longer move.
- Images fade in over 260ms (`animate-image-in`).
- `prefers-reduced-motion: reduce` cuts all CSS animations and transitions to 1ms. The Quick picks card then does not tilt or fly: it fades out over 150ms.

## Do's and Don'ts

### Do:

- **Do** let Recipe photos carry the color. Keep surfaces next to photos neutral.
- **Do** use the semantic tokens (`bg-primary`, `bg-accent`, `text-muted-foreground`, `shadow-card`). Change a color in `globals.css`, not in a component.
- **Do** use Fraunces at weight 600 for headings and Inter for all controls and body text.
- **Do** keep every touch target at 44px or more on mobile.
- **Do** use pills for chips, tags, and badges, and the 28.8px radius for image tiles.
- **Do** tint shadows with Espresso and keep them thin. Use `shadow-raised` for the Capture button only.
- **Do** give every new surface a dark theme value. The theme follows the system setting.
- **Do** apply the safe-area utilities to anything fixed to a screen edge.
- **Do** check every accent change in the tint and in the dark theme, not only on the dark button. Light versions of a hue can change its character.

### Don't:

- **Don't** invent a third chip style. A chip is a view chip (one choice) or a filter chip (toggle).
- **Don't** use pink, magenta, or purple tints. The owner rejected them as toy-like.
- **Don't** use blue as the accent (it reads as SaaS) or terracotta and orange (they read as an AI default).
- **Don't** copy the look of Cookidoo: its green, its card styling, or its brand feel. A similar flow is fine.
- **Don't** drift toward a food-delivery app: loud brand color, promo banners, or badges that shout.
- **Don't** drift toward a generic SaaS dashboard: grey cards, dense tables, small text, and no photos.
- **Don't** use Saffron, Herb Green, or Chili Red as decoration. Each one has one meaning.
- **Don't** put the Recipe title on top of the photo in cards. The title sits below.
- **Don't** use solid red buttons. Destructive actions use the tinted style.
- **Don't** use cold greys or pure black shadows. Every neutral has a warm tint.
- **Don't** set input text below 16px on mobile.
- **Don't** add a second raised element that competes with the Capture button.
