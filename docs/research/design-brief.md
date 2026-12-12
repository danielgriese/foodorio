# Foodorio redesign brief (image-led, mobile-first, ~390px)

Sources and confidence: Cookidoo help pages (search filters: category, ingredients include/exclude, preparation time, total time, portions, difficulty, device model, country/language, rating; sort by relevance/date/name/time; 20 categories; search optimised for mobile). The live mobile site was not rendered by the fetch tool (results load dynamically), so panel mechanics below are inferred from the help pages plus common patterns (Mela, Paprika, NYT Cooking, Pestle). Nothing is copied: no assets, colours, logo or text. Verify layout feel in a real browser if exact parity matters.

Domain terms to use in UI copy: Try queue, Recipe library, Favorites, Cooked recently, Discarded, Capture draft, Source. Current UI: a text-only card grid (`recipe-library-app.tsx`, 330 lines) with a ToggleGroup for lifecycle view, grey-olive neutral tokens (`--radius: 0.45rem`, Inter). That is the "boring" part.

## 1. Layout patterns

### App shell (mobile, <768px)
- Top: slim sticky header (56px): wordmark left, Capture button (icon+label "Add") right. No sidebar.
- Bottom tab bar, 4 tabs, 64px + safe-area inset: **Home**, **Library**, **Capture** (centre, raised round primary button), **Cooked** (Cooked recently), plus Account in header menu. Capture is the centre action because it is the main way content enters.
- Desktop (>=1024px): same screens, tab bar becomes a left rail (72px, icons+labels), content max-w 1200px.

### Home (Explore-style, scroll of rails)
Top to bottom:
1. Search bar (pill, 48px, tap opens full-screen search; see 2).
2. **Capture drafts strip** (only if drafts exist): one-line banner "2 Capture drafts need review" with thumbnails stack and chevron. Warm accent colour. Tap goes to drafts list.
3. **Quick chips row** (horizontal scroll, snap): Try queue, Favorites, Cooked recently, Under 30 min, Vegetarian. Chips deep-link to the Library with filters preset.
4. **Hero rail "Next up from your Try queue"**: large cards 280px wide, 4:5 ratio, horizontal snap scroll.
5. **Rails** (each: title + "See all"): Cooked recently (small 3:2 cards), Favorites, Recently added. Max 8 cards per rail.
- Rails use `scroll-snap-type: x mandatory`, 16px gutter, 12px gap, next card peeks 24px to signal scroll.

### Library (grid)
- Search field pinned under header, filter button right of it with badge count.
- Segmented control for lifecycle view: Try queue / All / Favorites / Discarded (reuse existing values TRY, ALL, FAVORITES, DISCARDED). Horizontal scroll chips, not a wrapped toggle group.
- Result count + Sort button row: "48 recipes" left, "Sort: Newest" right.
- Grid: 2 columns at 390px (gap 12px, page padding 16px), 3 at >=640px, 4 at >=1024px, 5 at >=1280px. Image-only tiles with text below (not overlay) so titles stay readable; two lines max, ellipsis.
- Optional list toggle (compact row: 88px square thumb left, title + meta right) for dense scanning. Default is grid. Persist choice in localStorage.
- Infinite scroll or "Load more" button; keep scroll position on back from detail.

### Card anatomy (grid card)
```
+------------------+
| image 4:5        |   radius 16px, object-cover
| [♥]        [New] |   top-right: favorite toggle 36px circle (glass bg); top-left: "New"/unseen dot-pill
|                  |
| [⏱ 35 min]       |   bottom-left: time chip on dark gradient scrim
+------------------+
Title (2 lines, 15/20 semibold)
Source domain · 4 servings   (12/16 muted, 1 line)
```
- Image ratio: 4:5 in grids and hero rails, 3:2 in small rails and list thumbs, 16:10 on desktop detail hero. Use `next/image` with `sizes` and `fill`.
- Unseen marker: 8px accent dot + "New" label top-left on recipes no member opened yet. Drop it once opened.
- Favorite: filled heart in accent on glass circle; optimistic toggle; 44px hit area.
- Meta chips: total time (always if known), yield, source host. Max 2 visible on card; rest on detail. Cooked recently adds "Cooked 3d ago" in place of source.
- Discarded cards: 60% opacity, greyscale image, "Discarded" label; restore action in card menu.
- Whole card is one link (min tap area, focus ring 3px primary/50). No nested interactive except the heart (stopPropagation).

### Capture entry point
- Centre tab opens a bottom sheet "Add a recipe" with three large rows: **Paste a link** (autofocus URL field + paste button), **Take or choose a photo** (`<input type=file accept=image/* capture=environment>`), **Write it yourself** (later). After submit: toast + the draft appears in the drafts strip with a spinner/"Reading recipe..." state.
- Pending Capture drafts indicator: red-free accent badge with count on the Capture tab icon, plus the Home strip. Draft card = tile with source thumbnail/URL favicon, status pill (Processing / Needs review / Failed), tap to review.

## 2. Search and filter UX

### Search
- Library: field sits under header; tapping focuses and expands to a full-screen overlay (back arrow left, clear X right). Shows Recent searches and suggested chips (categories, ingredients) before typing; live results after 250ms debounce.
- Search matches title, ingredients (using Ingredient aliases), source host.
- Free text vs ingredient: typing offers "Include ingredient: chicken" and "Exclude ingredient: chicken" suggestion rows (Cookidoo-style include/exclude).

### Filter sheet (bottom drawer)
- Trigger: "Filters" button with count badge. Opens a bottom sheet at 90% height (Base UI Dialog/Drawer; swipe down to close), sticky header "Filters" + "Clear all", sticky footer primary "Show 23 recipes" (live count updates as facets change).
- Facet groups in order, each an accordion section or a labelled block with chips (single pass, no nested pages):
  1. **Lifecycle view**: Try queue, All, Favorites, Cooked recently, Discarded (single-select; mirrors the top segmented control).
  2. **Category / course**: Starter, Main, Side, Dessert, Baking, Breakfast, Snack, Drinks, Sauces (multi-select chips with small icon).
  3. **Total time**: radio chips: Any, Up to 15 min, Up to 30, Up to 60, Up to 2 h, Over 2 h (buckets; uses Total time, not Preparation or Cooking time). Optional second row for Preparation time later.
  4. **Difficulty**: Easy, Medium, Advanced (only if the data has it; hide the group when no recipe has it).
  5. **Diet**: Vegetarian, Vegan, Gluten-free, Dairy-free.
  6. **Cuisine**: top 8 + "More" (searchable list).
  7. **Source**: chips of source hosts / platform (e.g. websites, Photo capture), top 6 by count.
  8. **Ingredients**: two token inputs "Must include" and "Must not include" with autocomplete from the Ingredient catalog; selected ingredients become removable chips. A "Use-now ingredients" shortcut can live here.
  9. **Yield**: 1-2, 3-4, 5-6, 7+ servings (low priority).
- Each chip shows facet counts when cheap ("Vegan 12"); disable (not hide) chips with 0 results.
- Behaviour: changes apply live to the result count in the footer; grid updates only on "Show N recipes" (avoids flicker behind the sheet). On desktop, same facets live in a left column, applied instantly.

### Active filters and results
- Below the search row: horizontal-scroll row of removable active-filter chips ("Main course x", "Up to 30 min x", "+ chicken x", "− nuts x"), with "Clear all" at the end as text button. Row hidden when none.
- Result count: "23 recipes" (aria-live polite). Empty result state offers "Clear all filters" and "Capture a recipe".
- **Sort** (bottom sheet or select, radio list): Relevance (only when searching), Newest added, Recently cooked, Name A-Z, Total time (shortest), Favorites first. Default: Newest added; Try queue view default: Try queue order.
- State lives in the URL query string (`?q=&view=&cat=&time=&inc=&exc=&sort=`) so back navigation and sharing work. Persist last used filters per member only if asked later.

## 3. Recipe detail

Order top to bottom at 390px:
1. **Hero image**: full-bleed, 4:3 (16:10 desktop, max-h 70vh), no radius at top, rounded 24px at its bottom edge by overlapping the content sheet. Floating glass buttons over image: back (top-left), favorite and "more" menu (top-right). Image gradient scrim 0->40% black at the top for button contrast.
2. **Title block** (content sheet overlaps hero by 24px): title 28/34 semibold (display font), Source line "from example.com" with external-link icon (Source attribution is a link to the original), status pill (In Try queue / Cooked 2x / Discarded).
3. **Meta row**: 3-4 equal stat cells with icon above value: Total time, Prep time, Yield, Difficulty. Divider lines between cells; hide cells with no data.
4. **Judgment controls** (reversible Recipe judgments): segmented trio "Keep trying / Favorite / Discard" as large 48px buttons under the meta row; selected state filled, with Undo toast.
5. **Ingredients**: heading with yield stepper ("Serves 4" with - / + buttons, 44px) since scaled quantities are estimates, show small note "Scaled amounts are estimates". Ingredient rows: quantity in bold column, name; 12px row padding; optional tap-to-tick (strike-through, local state only).
6. **Steps**: numbered cards, large number badge (primary circle), 16/26 body text, generous 20px gap, optional step photo. Scaled-yield note near steps: times and temperatures do not scale.
7. **Notes / Source attribution footer**: original URL, capture date, "Repair this recipe" edit link if instructions unavailable.
- **Sticky primary action**: bottom bar (above safe-area, replaces tab bar on detail) with full-width "Confirm cooked" button (56px, primary), plus compact secondary icon button for Undo when a cooking was just recorded (atomic Cooking Undo). Bar has top blur+border. Add `pb-28` to content so nothing hides behind it.
- Desktop: two columns under the hero: left sticky Ingredients (w 380px), right Steps; the Confirm cooked button stays in the header row.

## 4. Visual direction: "Market stall"
Warm, appetising, photo-first; the UI stays quiet so images carry colour. Not green or orange-brand-like; uses a tomato/terracotta accent on warm paper neutrals.

### Colour tokens (shadcn-compatible; replace the olive neutrals in `globals.css`)
Light (`:root`):
```
--background: oklch(0.985 0.006 85);       /* warm paper */
--foreground: oklch(0.22 0.02 55);         /* espresso */
--card: oklch(1 0 0);
--card-foreground: oklch(0.22 0.02 55);
--popover: oklch(1 0 0);
--popover-foreground: oklch(0.22 0.02 55);
--primary: oklch(0.56 0.16 38);            /* terracotta */
--primary-foreground: oklch(0.99 0.005 85);
--secondary: oklch(0.955 0.012 80);
--secondary-foreground: oklch(0.3 0.03 55);
--muted: oklch(0.955 0.012 80);
--muted-foreground: oklch(0.5 0.025 60);   /* AA on background */
--accent: oklch(0.93 0.04 75);             /* butter tint for selected chips */
--accent-foreground: oklch(0.32 0.06 50);
--destructive: oklch(0.55 0.21 27);
--border: oklch(0.91 0.012 80);
--input: oklch(0.91 0.012 80);
--ring: oklch(0.62 0.15 38);
--success: oklch(0.58 0.12 150);           /* cooked state, add to @theme inline */
--chart-1..5: terracotta, butter, sage oklch(0.65 0.07 145), plum oklch(0.45 0.09 340), slate oklch(0.5 0.03 250)
--sidebar*: map to background/foreground/primary/accent/border
```
Dark (`.dark`):
```
--background: oklch(0.17 0.012 55);
--foreground: oklch(0.96 0.008 80);
--card: oklch(0.21 0.014 55);
--popover: oklch(0.23 0.014 55);
--primary: oklch(0.72 0.14 40);
--primary-foreground: oklch(0.2 0.03 45);
--secondary / --muted / --accent: oklch(0.27 0.014 55) / accent oklch(0.32 0.04 60)
--muted-foreground: oklch(0.72 0.02 70);
--border: oklch(1 0 0 / 10%);  --input: oklch(1 0 0 / 14%);
--ring: oklch(0.72 0.14 40);
--destructive: oklch(0.68 0.19 25);
```
Check contrast: body text >=4.5:1, primary button text >=4.5:1 (terracotta 0.56 with near-white passes about 4.6:1; verify with a checker).

### Typography
- Body/UI: Inter (keep, already loaded via `--font-inter`).
- Display (titles, section heads): a warm serif such as Fraunces or Newsreader via `next/font`, exposed as `--font-heading` (already mapped to `--font-heading` in `@theme`). Weight 600, optical size auto.
- Scale (px/line-height): caption 12/16, meta 13/18, body 16/24 (recipe steps 17/28), card title 15/20 (Inter 600), section title 20/26 (serif), page title 28/34 (serif), hero detail title 30/36. Never below 12px; inputs 16px to avoid iOS zoom.

### Shape, depth, spacing
- `--radius: 1rem` (cards 16px = radius-lg; sheets 24px = radius-2xl; chips full pill; buttons 12px = radius-md).
- Shadows: cards rest `0 1px 2px oklch(0.3 0.03 55 / 8%)`, raised/hover `0 8px 24px -8px oklch(0.3 0.03 55 / 22%)`, bottom bars `0 -8px 24px -12px ... / 20%`. Dark mode: use border + lighter surface instead of shadow.
- Spacing: 4px base; page gutter 16px (mobile) / 24px (>=768) / 32px (>=1024); section gap 32px; card gap 12px; touch targets >=44px.
- Motion: 150-200ms ease-out; image fade-in on load; sheet slide-up; respect `prefers-reduced-motion`.

### Image treatment
- Always `object-cover`, background = per-recipe placeholder colour; fade in from blurred placeholder (`placeholder="blur"` or dominant colour stored at capture).
- Overlay chips use `backdrop-blur-md bg-black/40 text-white` on bottom gradient `from-black/55 to-transparent`; ensures contrast on any photo.
- Subtle inner 1px `ring-1 ring-black/5` on images so white photos keep an edge.
- Never crop faces of text; if images are tall screenshots, use `object-position: top`.

### Placeholder, empty, loading states
- **No image**: generated tile: background from one of 6 palette tints (hash of recipe id picks it), large faint food glyph (lucide `ChefHat`/`UtensilsCrossed`/`Soup`, picked by category) at 40% opacity, plus title initial in serif. Same aspect ratio as photo cards, so the grid never jumps. In detail hero, use a 3:1 slim tinted banner rather than a full empty photo.
- **Loading**: skeleton cards (aspect-ratio box + 2 text lines, shimmer, 8 tiles) matching real grid; rails show 3 skeletons. Image blur-in.
- **Empty Try queue**: illustration-free, uses a tinted tile + "Your Try queue is empty" + primary "Capture a recipe". **No results**: "No recipes match" + Clear all filters. **Empty library**: onboarding card with paste-link field inline.
- **Error**: inline card with retry; never a blank screen.

## 5. Prioritised component list (build in this order)
1. **Design tokens + fonts** in `globals.css` / layout (colours, `--radius`, shadows, serif heading font, `--success`). (~45 min)
2. **`RecipeCard`** (grid, rail and list variants; image, heart, New dot, time chip, meta) and **`RecipeImage`** (next/image wrapper with blur-in and generated placeholder). (~2 h)
3. **`AppShell`** with `BottomTabBar` (mobile) and left rail (desktop), safe-area handling, Capture centre button with drafts badge. (~1.5 h)
4. **`FilterSheet`** (drawer, facet groups, live count, Clear all) + **`ActiveFilterChips`** + **`SortSheet`** + URL-state hook (`useLibraryQuery`). (~4-5 h, biggest piece)
5. **`SearchOverlay`** (recent searches, include/exclude ingredient suggestions). (~2 h)
6. **Library screen**: `LifecycleChips`, result count row, responsive grid, skeletons, empty states. (~2 h)
7. **Home screen**: `Rail` component, `DraftsStrip`, quick chips. (~2 h)
8. **`CaptureSheet`** (paste URL, photo input) + draft cards/status pills. (~2-3 h)
9. **Recipe detail**: `DetailHero` with floating buttons, `MetaRow`, `YieldStepper` + `IngredientList`, `StepList`, `JudgmentControls`, `StickyCookBar` (Confirm cooked + Undo). (~4 h)
10. Polish: dark-mode check, reduced motion, focus rings, a11y labels, scroll-position restore. (~1.5 h)

Notes for the implementer
- Use existing shadcn/Base UI primitives (Sheet/Drawer, ToggleGroup, Badge, Skeleton, Empty) rather than new dependencies. Run `npx shadcn@latest add drawer` only if no drawer exists; ask the owner before adding a new library.
- Data access stays on TanStack Query + graphql-request; any new filter arguments need schema/operation changes and `npm run generate:graphql`.
- Filters that depend on data that does not exist yet (difficulty, diet, cuisine, category, cover image URL, dominant colour) should be shown only when present; list missing fields as follow-up schema work.
- Test at 390px first, then 768 and 1280; check iOS Safari bottom bar and safe-area.
