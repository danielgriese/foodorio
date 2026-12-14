# Foodorio: market, positioning, and go-to-market

_Researched 2026-12-13. Exploration for ideas. Not a decision, not a build plan, and not legal advice._
_All web sources were fetched on 2026-12-13 unless a line says otherwise. "Not verified" means no primary page was readable._

## Summary (answer first)

_Revised after the owner's feedback: the core of Foodorio is the loop from inspiration to a curated family library, not the votes. The Thermomix wedge is dropped as the lead, because Cookidoo's own app covers that community. Section 6 holds the comparison with ReciMe. Sections 3 and 4 keep the first analysis._

**Recommended pitch (owner's wording, second revision):** "You do not know what to cook today? Foodorio shows you what you always wanted to try, from everything you saved, to discover together with the people you love." Capture from many Sources is the base, not the pitch. See "The pitch" in section 6.

- ReciMe, the market leader, is an importer. It has no "want to try" list, no cooking history, no favourites, and no real household members (section 6).
- A secondary report names ReciMe's own weak point: import is a one-time action. Foodorio's loop (save, try, cook, judge) is a repeated action.

**Recommended path:** attack ReciMe on the loop and on trust, not on import or ad spend. Start in German, where ReciMe is still small (5,819 ratings in the German store against 352,580 in the US store).

1. Days 1-30: friends test with 5 to 8 Households. Measure the loop: which share of captured Recipes is cooked and judged within 30 days.
2. Days 31-60: lawyer and tax adviser. Build accounts, a shopping list, a full library export, and a paid mode without Stored video.
3. Days 61-90: a native iPhone app with a share sheet entry, as a TestFlight beta for 30 to 50 Households. Decide at day 90.

**What is missing to attack ReciMe, in order:** a native app with one-tap share; accounts and billing; a shopping list; TikTok and YouTube as Sources; a paid mode without Stored video.

**What ReciMe users miss and Foodorio can offer:** fair pricing without a forced trial (the loudest complaint by far); real Household sharing; favourites, notes, and order in the library; a check of each import; a full export so recipes cannot vanish.

**The three biggest risks:**

1. **Stored video is a blocker for a paid product.** The private-copy rule (§ 53 UrhG) does not fit a paid operator. Meta's policies, Apple guideline 5.2.3, and Google Play policy all forbid saving media without authorization. A paid Foodorio must embed or link the video and keep only text. The same applies to the yt-dlp service.
2. **Dependence on Instagram.** Instagram's terms forbid automated collection, and no official API gives the caption of another person's reel. All rivals have the same exposure. Meta can block the embed page at any time. This needs legal advice and a "paste the caption" fallback.
3. **ReciMe's money and speed.** ReciMe reportedly earns more than 1 million USD per month, ran about 296 Meta ads in September 2026, and looks for a German-language creator role. It can copy the loop faster than one developer can copy its reach.

**Honest size of the prize:** break-even needs about 20 paying Households. A side income of a few thousand EUR per year is a realistic first goal. To "attack the king" in earnest needs a native app and creator marketing; treat that as a second stage after the beta proves the loop. This is an estimate, not a sourced figure.

---

## 1. What Foodorio does that is hard to copy

Source: `README.md`, `CONTEXT.md`, and [issue 30](https://github.com/danielgriese/foodorio/issues/30).

1. **Household decisions on Recipes.** Cook-soon votes, Matches (two or more members want it), Quick picks (a short deck each member answers alone), and a Meal plan fed by the Cook-soon list.
2. **A Recipe life cycle.** Try queue, Cooking history, then Favorite, Keep, or Discard. The library stays curated instead of growing without end.
3. **Read from video.** When the caption has no recipe, Gemini reads speech, text overlays, and picture in one call. Only ReciMe and Deglaze state a similar function.
4. **Stored video in Foodorio's own player**, with "Use this frame as Recipe image". No rival states this. It is also the main legal problem (section 5).
5. **Honest Capture review.** A Capture draft is confirmed by a member. Estimates carry a "~" marker. A value the Source states always wins.
6. **Creator website follow.** A caption with "link in bio" leads to the Recipe on the creator's website. The Instagram post stays as Discovery Source.
7. **Cookidoo Capture** with "Open in Cookidoo" for the steps. No rival's page mentions Thermomix or Cookidoo.
8. **German and English Ingredient parser** with a seeded Ingredient catalog (398 Ingredients). It is deterministic, so it costs no model call.
9. **Low cost per Capture:** under 1 cent, about 2 to 3 cents with a long video or a photo page.

**Honest view:** points 3, 5, 6, 8, and 9 are engineering. A funded team copies them in weeks. Points 1 and 2 are product design; they are easy to copy in code, but no rival has chosen them. Point 4 cannot go into a paid product. The durable advantage is the combination for one target group, not one feature.

---

## 2. Competition

### Method and limits

- Sources: each app's website and help pages, the German and US App Store listings, and Apple's review feeds. Fetch date 2026-12-13.
- **Reddit was not reachable** (fetch blocked). Complaints come from recent App Store reviews only. Treat them as examples, not as counts.
- Google Play pages were partly unreadable. Android data is weaker.
- "NV" means not verified. "DE" means the German App Store.
- Paprika's current product is **Paprika 4**, not 3. It now has a subscription.

### Comparison table

| App | Platform | Price and model | Import: web / social video / photo | Household sharing | Meal plan | Shopping list | German | Main complaint (App Store reviews) |
|---|---|---|---|---|---|---|---|---|
| **Paprika 4** | iOS, Mac, Android, Windows | Free to 50 recipes on 1 device. Premium 9,99-17,99 EUR (period NV) | Yes / Premium, method NV / Premium scan | Premium family accounts | Yes | Yes | Yes | Version 4 puts old features behind a subscription |
| **Mela** | iOS, Mac | One-time 7,99 EUR | Yes / no / text scan | iCloud sharing | Yes (Calendar) | Yes (Reminders) | Yes | No update since 2025-06 |
| **Pestle** | iOS, Mac | Free to 15 recipes. 2,99 EUR/month, 29,99/year, 44,99 lifetime | Yes / caption only, on device / Pro | Households (Pro) | Yes (Pro) | Yes | Yes | Bugs and data loss after updates |
| **Crouton** | iOS, Mac | Plus 12,99 EUR (type NV). Discover 14.99 USD/year | Yes / no evidence / OCR and AI | iCloud family | Yes | Yes (Reminders) | Yes | Features moved behind a subscription |
| **Recipe Keeper** | iOS, Android, Windows, Mac | One-time 22,99 EUR per platform | Yes / caption only / OCR | Shared family collection | Yes | Yes | Yes | Purchase needed again per platform; sync gaps |
| **Umami** | iOS, Android, web | 30-day trial. From 0.99 USD/month, 9.99/year, 19.99 lifetime. Plan covers 5 people | Yes / caption only / scan | Shared cookbooks, 5 people | Yes | Yes | Yes | Empty Instagram import when the caption has no recipe |
| **Samsung Food** | iOS, Android, web | Free. Plus 7,99 EUR/month, 69,99/year | Yes / not claimed, reported failing / NV | Shared plans and lists | Yes | Yes, 23 retailers | Yes | List does not sync between partners |
| **ReciMe** | iOS, Android, web | Free: 5 imports per week. About 35 EUR/year | Yes / caption, then audio, then creator site / yes | Share by message only | Yes | Yes | Yes | Forced 7-day trial; billing disputes |
| **Flavorish** | iOS, Android, web | Free: 5 social imports in total. 5,99 EUR/month, 59,99/year | Yes / yes, method NV / yes | Shared lists, plans, collections | Yes | Yes | No | Recipes vanish; 5-import cap |
| **Honeydew** | iOS, Android | Free limit not stated. 5,99 EUR/month, 44,99/year | Yes / yes, method NV / Plus | Up to 6 members, owner pays | Yes | Yes | Yes | Crashes; unwanted charges |
| **CookBook App** | iOS, Android, web | Free: 20 recipes. 7,99 EUR/month, 44,99/year | Yes / caption or link only / scan | "Soon", not shipped | Pro | Yes | Yes | New 20-recipe limit after years of free use |
| **Deglaze** | iOS, Android | Free: 20 imports, then 5 per week. Pro 49,99 EUR/year | Yes / caption, then speech, overlays, visuals / yes | Free; one Pro covers the household | Pro | Yes | No | Not collected |
| **Pepper** | iOS, Android | Import free. Pepper+ 5,99-9,99 EUR/month | Yes / yes, AI / NV | Folders with friends, social feed | NV | NV | No | Not collected |
| **Miso** (Berlin) | iOS | Plus 9,99-59,99 EUR (periods NV) | Yes / yes, "incl. videos" / yes | Recipe sharing only | Yes | Yes | Yes | Not collected |
| **Choosy** (DE) | iOS, Android | Premium 6,99-144,99 EUR (periods NV) | Yes / Instagram, TikTok / NV | Shared plan | Yes | Yes, REWE delivery | Yes | Own imports hidden without Premium |
| **Was kann ich essen?** (DE) | iOS, Android | Year 24,99-47,95 EUR; one-time 55 EUR | Yes / yes / yes | Shared list; account for 2 | Yes, with budget | Yes | Yes | Paywall for ingredients; no support |
| **körbchen** (DE) | iOS | Free to 10 recipes. 1 EUR/month, 10/year, 40 one-time, per household | Yes / "social posts" / OCR | Household, live sync | Yes | Yes | Yes | Not collected |
| **Cookidoo** | iOS, Android, web, Thermomix | 60 EUR/year (69,99 in the iOS app) | Only Cookidoo and Rezeptwelt recipes per Vorwerk help; any URL NV | Household uses one account | "Meine Woche" | Yes | Yes | 60 EUR too high; too few everyday recipes |
| **Chefkoch** | iOS, Android, web | Free with ads. PUR 14,99 EUR/year. PLUS 5,99/month | Link import / no / no | Not mentioned | Yes (paid likely) | Yes | Yes | Ads; forced account; saved recipes lost |
| **KptnCook** | iOS, Android | Free tier. Premium up to 59,99 EUR | No import found | Up to 5 people, owner pays | Premium | Free | Yes | Paywalls; few free recipes |
| **Kitchen Stories** | iOS, Android, web | Plus 7,99 EUR/month, 79,99/year | Plus: social and other sources | Not mentioned | Suggestions | Yes | Yes | Saved recipes lost after forced sign-in |
| **Bring!** | iOS, Android | Free. Premium 9,99 EUR/year | Ingredients to list only | Free, real time | No | Core | Yes | Ads in a paid plan |
| **Mealime** | NV | NV (site returned HTTP 402; no DE store hit) | NV | NV | NV | NV | NV | NV |

Ratings for scale (DE store / US store): ReciMe 5,819 / 352,580. Paprika 4 2,186 / 54,900. Recipe Keeper 3,564 / 31,900. Cookidoo 594,773 in DE. Chefkoch 273,973 in DE. Deglaze 26 / 4,202. Honeydew 33 / 2,141. Pestle 142 / 1,900.

**Does any rival keep the video?** No source says so. Honeydew's help says the source link leads back to the original post. CookBook reads caption or link only. Pepper's release notes speak of links to the original video. The others do not state it (NV).

**Self-hosted rivals:** Mealie (14,156 GitHub stars) and Tandoor (8,776 stars). Neither lists Instagram or video import.

### The 5 closest rivals

**1. ReciMe (Australia): the market leader for social import.**
- Claims 15 million users. A secondary report (36kr, 2026-11-12, AppMagic data) gives about 2.78 million USD revenue in 30 days.
- Import order: caption, then video audio, then the creator's website. This is close to Foodorio's Capture.
- Weak points: no Household library in the store text; forced trial and billing complaints dominate recent reviews; Instagram share "stopped working" (DE review, 2026-12-06).
- Lesson: growth came from TikTok creators and word of mouth (20,000 to 400,000 users in 2023), later from paid ads. A solo developer cannot win this fight head-on.

**2. Deglaze (Seattle): the closest product.**
- Reads speech, on-screen text, and visuals when the caption has no recipe. Household sharing is free; one Pro plan (49,99 EUR/year) covers the household.
- Weak points for the German market: English only, 26 DE ratings. No votes, no Try queue.
- Lesson: "one plan per household" already exists. Foodorio cannot claim it as unique.

**3. Honeydew (Red Honey LLC): household plan with German localisation.**
- Up to 6 members, the owner pays. Meal plan, list by aisle, nutrition, cook mode. German language. 24,774 Google Play ratings.
- Keeps a link to the video, not the file.
- Weak points: confusing plan names (Plus, Pro, Premium), crashes, charge disputes.

**4. Pestle (solo developer): the indie reference.**
- Households, 14-day meal plan, and a clear price ladder with a lifetime option (44,99 EUR).
- Reel import is caption only. Apple platforms only.
- Lesson: an indie can live next to funded rivals with a polished native app and fair pricing. Pestle is native; Foodorio is not.

**5. körbchen (Germany): the German household collector.**
- Household with live sync, meal plan, merged shopping list, OCR, social posts. Price: 10 EUR per year for the household.
- Only 1,348 DE ratings after years in the store. Lesson: the German collector niche is small, and its price anchor is low.

**The incumbent in the Thermomix niche is Cookidoo itself.** It has more than 6.3 million subscribers worldwide and costs 60 EUR per year. Its own import covers Cookidoo and Rezeptwelt recipes; import of any web address is not verified. Reviewers complain about the price and about too few everyday recipes. Third-party Chrome tools (Cookidrop, 24,99 EUR lifetime; CookAdapt) already push web recipes into Cookidoo. Vorwerk's position on these tools is not verified.

---

## 3. Gaps and USP

### Where Foodorio stands

| | Area |
|---|---|
| **Clearly better** | Household decisions (Cook-soon votes, Matches, Quick picks). Recipe life cycle (Try queue, Favorite, Keep, Discard). Cookidoo Capture. Honest review with marked Estimates. Video in the app (private use only). |
| **Equal** | Capture from websites, captions, and photos. Read from video (ReciMe and Deglaze also do it). Meal plan. German language. Filters and tags. |
| **Behind** | No native app: no share sheet entry on iPhone; a Shortcut must be built by hand. No shopping list (every rival in the table has one). No email onboarding, no accounts, no billing. No nutrition, no grocery delivery. No store presence, no reviews, no brand. One developer: no support team, bus factor of one. |

The largest gaps for a sale are the shopping list and the onboarding, not the Capture.

### Three candidate USPs, ranked

_First ranking. The owner corrected it: the loop from saving to a curated library is the core, and the votes support it. See the summary and section 6._

**1. "From saved reel to family dinner: everyone votes, and the Matches go on the week plan."**
- Target customer: couples and families who save many recipes and never cook them, and who argue about "what do we eat this week".
- Proof today: Quick picks, Cook-soon votes, Matches, and the Meal plan work in production for one Household.
- Why first: no rival found has it. It needs no platform permission. It makes Capture a means, not the product. The 36kr report names ReciMe's risk: import is a one-time action. A weekly decision is a repeated action.

**2. "One German recipe library for everything: Instagram, Chefkoch, Cookidoo, and grandmother's cookbook."**
- Target customer: German families with a Thermomix who also cook without it. They pay 60 EUR per year for Cookidoo and still keep recipes in five places.
- Proof today: Cookidoo Capture, the bookmarklet for Chefkoch, photo Capture, the German parser.
- Why second: the audience is clear and reachable, but the claim depends on Cookidoo's terms and on the Thermomix brand (section 5).

**3. "Share a recipe reel once. Foodorio reads the recipe, even when it is only spoken in the video."**
- Target customer: heavy Instagram savers.
- Proof today: Read from video, with measured cost of 1 to 2 cents.
- Why third: ReciMe and Deglaze say the same sentence, with native apps and marketing budgets. This is the entry ticket, not the difference.

---

## 4. Go-to-market

### Unit economics (shared by all strategies)

Assumptions (estimates): one active Household makes 20 Captures per month; 6 need a video read; 2 are photo Captures with 3 pages. 1 USD is taken as about 0.90 EUR (not fetched).

| Cost per active Household per month | Amount | Basis |
|---|---|---|
| Model calls | about 0.20-0.40 USD | README: 0.005 USD per text Capture, 0.007-0.02 per video read, 0.03 per photo page |
| Stored video (private use only) | about 0.10-0.17 USD | 15 MB per minute; storage 0.023 USD per GB-month (snippet, not verified); egress 0.12 USD per GiB |
| Images and database | under 0.02 USD | Neon 0.35 USD per GB-month |
| **Variable total without stored video** | **about 0.25-0.45 USD** | |

- **Video cost is small. The video problem is legal, not financial.**
- Fixed cost: Vercel Pro 20 USD per month, Neon about 5 to 15 USD, Cloud Run inside the free tier, domain and mail about 5 USD. Total about 30 to 40 USD per month.
- Payment on the web: Stripe 1.5 % + 0,25 EUR, Billing 0.7 %, Tax 0.5 %. On 29 EUR this is about 1,03 EUR (3.6 %). On a 3,99 EUR monthly charge it is about 0,36 EUR (9 %). Annual plans are much cheaper to collect.
- A merchant of record (Paddle: 5 % + 0.50 USD) costs about 1,90 EUR on 29 EUR and handles EU VAT.
- Example at 29 EUR per year, with 19 % VAT: net 24,37 EUR, minus 1,03 EUR fees, minus about 4,30 EUR variable cost. **Contribution: about 19 EUR per Household per year.** Break-even on fixed cost: **about 20 paying Households.**
- With a native app and Apple purchase (15 % in the Small Business Program), the contribution falls to about 15 EUR.
- Benchmarks (RevenueCat 2026): median yearly price 34.80 USD; download-to-paid 2.0 %; trial-to-paid 29.7 % in Western Europe; year-1 retention 28 % for yearly plans and 8 % for monthly plans. So: sell the yearly plan.
- A hard limit is needed on Captures per Household per day. The Gemini price list changes: the fetched page shows a doubled price for the larger Flash models from 2027-01-01.

### Strategy A: German family wedge, starting with Thermomix households

- **Target group:** German families who plan meals for the week. Germany has 11.83 million families and 41.1 million private households (Destatis, 2025). Cookidoo has more than 6.3 million subscribers worldwide. Vorwerk publishes no German figure. About 29 % of Vorwerk's direct-sales revenue comes from Germany, so 1 to 2 million German subscribers is a rough guess, not a sourced number.
- **Channel:** friends and their friends first. Then Thermomix and family communities (Facebook groups, Rezeptwelt forum, family bloggers with a "Wochenplan" theme). Group sizes are not verified today; an old ranking names groups with 56,000 to 77,000 members.
- **First 100 users:** 5-8 friend Households, each brings 2 more (about 20). Then 2 honest posts in communities with a waitlist, and 3 micro-creators paid 100 to 300 EUR each (rates conflict in the sources: 25 to 500 EUR per post).
- **Pricing:** one plan per Household, up to 6 members, 29 EUR per year or 3,49 EUR per month. Free: 25 Recipes with all functions, no forced trial. Anchors: körbchen 10 EUR, ReciMe about 35 EUR, Honeydew 44,99 EUR, Deglaze 49,99 EUR, Cookidoo 60 EUR. The rivals' loudest complaints are forced trials and paywalls on old features; a plain offer is a selling point.
- **Build first:** email onboarding and Household invitations; billing on the web; legal pages with cancel and withdrawal buttons; a paid mode without stored video (embed and link only); a shopping list, at least export to Bring! or Reminders; a share target for Android.
- **Effort:** about 6 to 8 weeks of evening work for the product, plus 5 to 8 days for the operator duties.
- **Main risk:** Cookidoo's terms and the Thermomix brand. Do not advertise "Cookidoo import" before legal advice. The wedge also works as "for families who plan the week" without the brand name.

### Strategy B: creator-led growth on Instagram

- **Target group:** people who save recipe reels. About 44 % of German adults use Instagram (Statista snippet, not verified). The share that saves recipes is unknown.
- **Channel:** 10 to 20 German food creators with 10,000 to 100,000 followers. Offer: every Recipe links back to the creator, the video plays as Instagram's embed (the view counts for the creator), and Foodorio learns the Creator website. Pay a share of the first year's revenue.
- **First 100 users:** 5 creators, each brings 20 users with a "Save to Foodorio" link in a story.
- **Pricing:** free with 5 Captures per week (the ReciMe pattern), then 34,99 EUR per year.
- **Build first:** a native iOS share extension (the Shortcut setup loses most cold users; this is a judgment, not a measured figure), a public Recipe share page, referral tracking, and everything from strategy A.
- **Effort:** about 10 to 14 weeks, plus App Review risk (guidelines 4.2, 5.2.2, 5.2.3).
- **Main risk:** this is ReciMe's home ground, and ReciMe has revenue for paid ads. The product depends completely on Instagram. Whether creators welcome or reject import apps is not verified; in 2021 bloggers forced the site Recipeasly offline within hours.

### Strategy C: open source and self-hosting for English-speaking enthusiasts

- **Target group:** self-hosters and app enthusiasts. Mealie has 14,156 GitHub stars, Tandoor 8,776. Neither lists Instagram or video import, so Foodorio would fill a visible gap.
- **Channel:** Show HN (rules: easy to try, no sign-up wall), r/selfhosted, Product Hunt. Subreddit sizes are not verified.
- **First 100 users:** publish the repository with a one-command setup and "bring your own Gemini key". A good Show HN post can bring 100 installs in a week; this is an estimate.
- **Pricing:** self-hosting is free. A hosted plan costs 39 USD per year, without stored video.
- **Build first:** a Docker setup that does not need Vercel (the Workflow SDK and Blob storage need a check), English documentation, a licence choice.
- **Effort:** about 4 to 6 weeks.
- **Main risk:** low income, because self-hosters rarely pay, and support work for one developer. One advantage needs a lawyer's view: a self-hosted instance is the user's own private copy, so stored video may stay there. This document cannot judge that.

### Recommended path and 90-day sequence

_First recommendation. Superseded by section 6: the Thermomix community is no longer the lead, because Cookidoo's own app serves it._

**Recommendation: strategy A with USP 1.** Keep strategy C as the exit if the beta shows low willingness to pay. Do not start strategy B without a native app and a budget.

Reasons: the owner is the target customer, the first users are reachable without ad spend, the German niche has few strong collectors, and the Household decision layer is the one part no rival has.

| Days | Work | Result that counts |
|---|---|---|
| 1-30 | Friends test: 5-8 Households, free, by invitation. Build email onboarding and invitations. Watch each Household's first Capture in person. | Captures per Household per week. Share of Households with a Match. Share still active in week 4. The 3 most missed functions. |
| 31-60 | Lawyer consultation (1-2 hours, agenda in section 5). Tax adviser. Legal pages. Paid mode without stored video. Shopping list, first version. German landing page with waitlist. Ask each friend Household: "Would you pay 29 EUR per year?" and take the money as a "founding Household" offer. | A clear answer on video, Instagram, and Cookidoo. At least 5 Households that pay. |
| 61-90 | Paid beta: 30-50 Households from the waitlist and 2 communities. Stripe on the web. One short interview per week. | **Decision gate at day 90:** continue if 40 % or more of beta Households are active in week 4 and 10 or more pay. If not, keep Foodorio private or publish it as open source (strategy C). |

The gate numbers are proposals. The owner sets them before the beta starts.

---

## 5. Risks

**This is desk research, not legal advice.** Where it says "needs legal advice", a lawyer for copyright and IT law must answer. Court decisions marked "secondary" were read only in press or law-firm summaries.

| # | Risk | What the sources say | Class |
|---|---|---|---|
| 1 | **Stored video and own player** | § 53 UrhG allows private copies by a natural person without commercial purpose; a copy by another party must be free of charge. Meta Developer Policies 6.2 restrict import and saving of content. Apple guideline 5.2.3 and Google Play policy forbid saving third-party media without authorization. CJEU VCAST and Ocilion (secondary) deny the private-copy rule to commercial recording services. | **Blocker for a paid product** |
| 2 | **yt-dlp download service** | OLG Hamburg, 2024-11-21, 5 U 54/23 (secondary): YouTube's cipher is a technical protection measure (§ 95a UrhG); the host of the tool's website was liable. A service that runs the tool is closer to the act. Whether Instagram's delivery is such a measure is open. | **Blocker for a paid product** |
| 3 | **Dependence on Instagram** | Instagram's terms forbid automated collection without permission. The oEmbed documentation calls extraction and storage of content "strictly prohibited". No official API gives the caption or video of another account's reel. Meta v. Bright Data (US, 2024, secondary) went against Meta for logged-out scraping, but it is a US contract ruling. No Meta lawsuit against a recipe app was found. Likely first steps: technical blocking, then a cease-and-desist letter. | **Needs legal advice.** Also a business risk no lawyer removes. |
| 4 | **Read from video in a paid product** | It needs a download first. § 44b UrhG may cover a short-lived copy for analysis and requires deletion afterwards. | **Needs legal advice** |
| 5 | **Copyright in recipe text** | § 2 UrhG needs a personal creation. OLG Hamburg 2012 (secondary): 2 of 127 recipe texts were protected. Plain ingredient lists and steps are mostly facts. A word-for-word Source snapshot is more exposed than a normalised Recipe. | **Manageable** for normalised text with a Source link. **Needs legal advice** for the Source snapshot. |
| 6 | **Recipe photos** | § 72 UrhG protects every photograph. BGH I ZR 166/07 (secondary): a recipe platform was liable for photos; damages of 19,250 EUR in the Hamburg case. Both cases concern public display. Foodorio shows cached images only to one Household. | **Needs legal advice** |
| 7 | **Cookidoo terms** | Terms of 2026-05-06: use only for own, non-commercial purposes; commercial use needs written consent (1.3.5); no download by other technical means (1.3.6); content is stated as protected. No Vorwerk action against third-party tools was found. Brand use in marketing adds trademark and competition questions. | **Needs legal advice** |
| 8 | **Role under the Digital Services Act** | The hosting privilege (Art. 6) covers information provided by the user. Foodorio's server fetches and shapes the content itself, which looks like an active role. This is an inference. | **Needs legal advice** |
| 9 | **Public sharing of captured Recipes** | A public page turns a private copy into making-available. The glossary's "Recipe share" would do this. | **Blocker unless limited** to Recipes a member wrote |
| 10 | **GDPR and operator duties in Germany** | Impressum (§ 5 DDG), privacy policy, processor agreements (Vercel, Neon, Google), cancel button (§ 312k BGB), withdrawal button (§ 356a BGB, in force since June 2026 per a chamber of commerce page), small-business VAT rule (§ 19 UStG: 25,000 and 100,000 EUR), EU one-stop shop above 10,000 EUR cross-border sales, trade registration (§ 14 GewO). The Impressum makes an address public. | **Manageable:** about 5-8 working days, plus a tax adviser |
| 11 | **Gemini API terms** | Terms of 2026-03-23: paid services are required for users in the EEA; paid data is not used to improve products; the service must not be likely to be accessed by persons under 18. | **Manageable:** adult account holders only; no child profiles |
| 12 | **AI cost at scale** | About 0.25 to 0.45 USD per active Household per month against about 2 EUR net revenue. Prices change: the larger Flash models double on 2027-01-01. `gemini-4-hydrogen` was not on the part of the price page that was read (not verified). | **Manageable** with a daily Capture limit and one module that names the models |
| 13 | **Apple: web app** | Home-screen web apps work in the EU (Apple reversed its 2024 plan; no later change found). Web Push works since iOS 16.4. Web Share Target is still missing in WebKit (bug 194593, status NEW, last change 2026-12-04). Payment on the web carries no Apple commission (inference from the rules' scope). | **Manageable**, but a real onboarding handicap |
| 14 | **Apple: native app** | Guideline 4.2 rejects thin web wrappers. 3.1.1 requires in-app purchase for in-app unlocks. 5.2.2 and 5.2.3 concern third-party content and media saving. EU commission between 10 % and 26 %, depending on the route; the Apple page was partly inconsistent when read. | **Product decision.** A native app with stored video fails 5.2.3 on its face. |
| 15 | **One developer** | Not a source question. Support, outages, and illness all fall on one person. Rivals' reviews punish lost recipes hardest. | **Manageable** with backups, an export function, and a small user count |

**Where this document cannot judge:** who is the "maker" of a copy in a paid Capture service; whether Meta's terms bind a logged-out server fetch under German law; whether a privately shown cached image infringes; whether "Cookidoo" and "Thermomix" may appear in marketing.

**What the market does** (ReciMe help article, Deglaze and Pestle terms): Capture only on a user's action, one link at a time; private by default, no public library; the user confirms the right to save; a visible takedown contact. No rival says that it stores video.

**Agenda for one lawyer hour:**

1. In a paid Capture service, who makes the copy, and does § 53 UrhG help at all?
2. Does § 44b UrhG cover the model's reading of one page or one video, and what must be deleted afterwards?
3. Is a cached image, shown only to one Household, an infringement by the operator? Does a link to the original image solve it?
4. Do Instagram's terms bind a logged-out fetch of the embed page, and what is the realistic exposure?
5. May a paid product name Cookidoo and Thermomix as a Source in its marketing?

---

## 6. Foodorio against ReciMe (added after the owner's feedback)

Sources: ReciMe's help centre (about 30 articles), website and store pages, and 2,424 App Store reviews from 6 countries (US, GB, AU, CA 500 each; DE 334; FR 90). Limits: the help centre is not fully readable and contradicts itself on free and paid functions; Google Play, Trustpilot, and Reddit were not readable. The Foodorio column comes from `README.md`, `CONTEXT.md`, and a keyword check of `src/`.

### The owner's correction

The votes are not the core. The core is this loop: get inspired in many places, save everything in one Recipe library, cook new things instead of the same dishes, then keep or discard, and curate the result as a family. The comparison below uses this loop as the measure.

### Feature comparison

| Area | ReciMe | Foodorio today | Who leads |
|---|---|---|---|
| Save in one tap | Native share sheet on iOS and Android; Chrome extension | Apple Shortcut built by hand; bookmarklet | ReciMe, clearly |
| Sources | Instagram, TikTok, YouTube, Facebook, Pinterest, websites, photos (3 images), pasted text, Paprika and Evernote import | Instagram, websites, Cookidoo, photos (8 pages), pasted text, own recipes | ReciMe on breadth; Foodorio on Cookidoo and long printed recipes |
| Recipe only in the video | Caption, then audio, then the creator's site | Caption, then the Creator website, then speech, overlays, and picture | About equal; Foodorio also reads on-screen text |
| The video itself | Not stated; users report a link to the post | Stored video in Foodorio's own player; frame as Recipe image | Foodorio for private use only (section 5) |
| Check before saving | Documented for photo and pasted text only | Every Capture is a reviewed Capture draft; Estimates are marked | Foodorio |
| **The loop: try, cook, judge** | No "want to try" list, no cooking history, no favourites, no discard; delete is permanent | Try queue, Cookings, Favorite, Keep, Discard with restore | **Foodorio, clearly** |
| Order in the library | Cookbooks, tags, ingredient filter, ratings and comments; no subfolders, no notes | Search with counted filters, diets, course, cuisine, Occasion, tags; Recipe folders in work | About equal; different strengths |
| **Household** | One shared login on many devices; shared cookbooks on iOS only | Up to 6 Household members, each with an own link; one shared library | **Foodorio** |
| Decide together | None | Cook-soon votes, Matches, Quick picks | Foodorio |
| Meal plan | Free, one week; an AI week plan in Plus | Meal plan by date, fed by the Cook-soon list | About equal |
| Shopping list | Yes, sorted by aisle; checkout with Instacart, Kroger, Walmart (US) | None | ReciMe, clearly |
| Nutrition, scaling, units | Plus; reviews report wrong values | Scaling by Recipe yield; no nutrition; no unit conversion | ReciMe on breadth |
| Cook mode | Yes (Plus, per two articles) | Yes, large text | Equal |
| Translation | Automatic at import | None | ReciMe |
| AI help in a recipe | "Ask ReciMe" chat (substitute, simpler, healthier) | None; "Improve a Recipe from the web" is an idea in issue 30 | ReciMe |
| Devices | iPhone, iPad, Mac, Vision, Android; web app in beta | Web app on every device; home-screen app | ReciMe on native; Foodorio on the web |
| Export of the library | Per recipe only (PDF in Plus) | None | Open for both |
| Languages | 5, with German | German and English | ReciMe |
| Price | Free: 5 saves per 7 days. Plus about 35 EUR per year | Not sold | — |

### What is missing to attack ReciMe (must have, in order)

1. **A native app with a share sheet entry**, at least on iPhone. One-tap save is what ReciMe's happy reviews praise most ("no more screenshots"). Effort: about 3 to 5 weeks for a thin native shell with a share extension (estimate). Apple guideline 4.2 rejects thin web wrappers, so the shell needs real native value.
2. **Accounts, onboarding, and billing.** Email sign-up, Household invitations, a plan. Effort: about 2 to 3 weeks.
3. **A shopping list.** ReciMe's users praise it. Foodorio's Ingredient catalog is an advantage here: it can merge "2 Zwiebeln" and "1 onion" into one line without a model call. ReciMe's reviews ask for exactly this merge.
4. **TikTok and YouTube as Sources**, read as text with a link to the video.
5. **A paid mode without Stored video** (section 5).

Later, not first: nutrition, unit conversion, translation, widgets, grocery delivery.

### What Foodorio has in addition today

1. **The loop.** Try queue, Cookings, Favorite, Keep, Discard. ReciMe has none of these.
2. **A real Household.** Members with own access, one shared library, votes, and a shared Meal plan. ReciMe shares one login.
3. **A reviewed Capture.** Each import is checked by a member, and Estimates carry a marker.
4. **Deeper reading of the Source:** text overlays in the video, the Creator website remembered per creator, Cookidoo, 8 photo pages.
5. **A German and English Ingredient catalog.**

### What ReciMe's users miss, and what Foodorio can do with it

Counts are lower bounds from 2,424 reviews; 43 % of the sample has 1 or 2 stars.

| # | Unmet need | Reviews | Foodorio today | Idea |
|---|---|---|---|---|
| 1 | Price too high; wish for a one-time purchase | 171 | Not sold | One plan per Household and a lifetime option. Pestle and Umami show that lifetime plans work for small apps. |
| 2 | Free plan too small or forced trial before any use | 131 | — | A free plan without a card: for example 25 Recipes with all functions. Say "no trial trap" in the store text. |
| 3 | Charged after cancellation; no answer from support | 117 and 53 | — | A visible cancel button (German law requires it) and an answer within 2 days. For one developer this is a promise that costs time. |
| 4 | Wrong or incomplete imports; failed imports | 47 and 47 | Review step; "Capture again"; partial content is kept with a warning | Already better in design. Keep it visible in the native flow. |
| 5 | Order: favourites, notes, sort by rating or recents, subfolders | about 28 | Favorite and filters exist; Recipe folders in work | Add sort by "last cooked" and "added". Check that Recipe notes are built. |
| 6 | Wrong nutrition values | 28 | No nutrition | Do not add nutrition until the values are reliable. "No invented numbers" fits the Estimate rule. |
| 7 | Recipes vanished after an update | 21 | No export | **A full library export** (one file with all Recipes and images). Promise: "Your recipes are yours." Low effort, strong trust signal. |
| 8 | Shopping list: merge duplicates, export, store choice | about 18 | None | See "must have" 3. Export to Apple Reminders and Bring! first. |
| 9 | No real household sharing | about 12 | Built | Make it the second sentence of the pitch. |
| 10 | Translate a saved recipe; dark mode; widgets | under 10 each | Dark mode classes exist; no translation | Translation is one cheap model call per Recipe. Useful for a German household that saves English reels. |

Thermomix has 2 mentions in 2,424 reviews. This supports the owner's view: it is not a lead topic.

### The pitch (second revision by the owner)

The story runs end to end: collect from everywhere, curate together, and on the day with no idea Foodorio answers "what do we cook today?" with a Recipe the Household always wanted to try. The feeling is curiosity and trying new things together, not administration.

- **Why it is stronger than "import":** "What do we cook today?" is a daily question. Import is a one-time action per Recipe.
- **What keeps it apart from KptnCook, Choosy, and AI meal planners:** they answer the same question with their own or generated recipes. Foodorio answers from the Household's own saved Recipes. The words "what you always wanted to try" must stay in the sentence.
- **Would the pitch alone beat ReciMe? No.** It makes Foodorio different. Three things must be true before it wins users:
  1. **The answer exists as one screen.** Today the parts exist (Try queue, Cook-soon list, Matches, Quick picks, Occasion, Cooking history). A "Today" suggestion that combines them is not built: time today, weekday or weekend, not cooked lately, votes, season.
  2. **The cold start is solved.** The promise needs about 20 to 30 saved Recipes. A new Household has none. Ideas: a first session that captures 5 saved reels at once, import of an existing library from another app, and photo Capture of a family cookbook.
  3. **Saving takes one tap.** Without a share sheet entry the library does not fill.
- **Is it enough to start in Germany? Yes, as a test.** Two numbers decide: how often a Household opens Foodorio on a day without a Capture, and which share of saved Recipes it cooks within 30 days.
- **Defence:** ReciMe can copy a "Today" screen in weeks. Its stated focus is the importer, so the gap exists now. Speed and the German market are the protection, not the idea.

### How to attack: the honest picture

- **Do not attack on import.** ReciMe's stated strategy is to "double down" on the importer. It has a team, about 2 million USD of funding, about 296 live Meta ads (third-party tracker, September 2026), and a TikTok account with about 212,800 followers (snippet).
- **Attack where ReciMe chose not to build.** Its founders said they focus on the importer, not on what happens after the save. The pitch: "ReciMe saves recipes. Foodorio gets them cooked."
- **Attack on trust.** The largest complaint groups are price, trial, billing, and lost recipes. A small product can win here with a plain offer, a free plan, an export, and real answers.
- **Start in German.** ReciMe is 75 % US (2024). Its German store page has 5,819 ratings. But a hiring signal for a German-language creator role shows that it comes. The window is open now, not for years.
- **Target customer:** couples and families who already have 100 or more saved reels or a full ReciMe library and still cook the same 10 dishes.
- **The number to prove in the friends test:** the share of captured Recipes that a Household cooks and judges within 30 days. If this number is good, it is the marketing claim. If it is low, the loop does not work as a USP and the attack has no base.

### Revised 90-day sequence

| Days | Work | Result that counts |
|---|---|---|
| 1-30 | Friends test with 5-8 Households on the web app. No new big functions. | Captures per week; share of Recipes cooked and judged in 30 days; what each Household misses first. |
| 31-60 | Lawyer and tax adviser. Accounts and invitations. Shopping list, first version. Full export. Paid mode without Stored video. | Legal answers on video and Instagram. 5 Households that say they would pay, and pay. |
| 61-90 | Native iPhone shell with share sheet entry. TestFlight beta with 30-50 Households, found through friends and 2-3 small German food creators. | **Gate:** 40 % of beta Households active in week 4, and 10 that pay. If not: keep Foodorio private, or publish it as open source. |

**Where this cannot be judged from the desk:** whether people pay for "getting recipes cooked" and not only for the import. Only the test answers that.

Detailed notes with one source per fact: `market-research-recime-deep-dive.md` in the shared session notes. Main sources: https://recime.app , https://recime.app/help/en/ (single articles), https://apps.apple.com/us/app/recime-recipes-meal-planner/id1593779280 , https://apps.apple.com/de/app/recime-rezepte-essensplaner/id1593779280 , Apple review feeds `https://itunes.apple.com/<country>/rss/customerreviews/page=<n>/id=1593779280/sortby=mostrecent/json`, https://www.smartcompany.com.au/startupsmart/news/recime-sizzles-jumping-20000-400000-users-in-2023/ .

---

## 7. Ideas: the "today" decision and the ramp-up (added after the owner's feedback)

**The story for marketing (owner's wording):** Foodorio brings a household together around one shared Recipe collection from every Source. Today the partners send each other Instagram links in WhatsApp, and nothing happens with them. In Foodorio the links become Recipes, and the household makes them happen. Picture for ads: a couple or a family that cooks a new dish on a Tuesday evening.

### "What do we cook today?"

The glossary already defines the parts: Use-now ingredients, Pantry staple, Missing ingredient, Recipe feasibility, Cook-soon vote, Match, Quick picks. Use-now ingredients and Recipe feasibility are not built (issue 30 lists them as out of scope).

1. **Say what is in the fridge.** A member speaks or types: "chicken, half a cabbage, cream". One model call turns speech into Use-now ingredients, mapped to the Ingredient catalog. Gemini takes audio input; the cost is well under 1 cent per call (estimate from the price list).
2. **Foodorio orders the library by Recipe feasibility.** Recipes with no or few Missing ingredients come first. Pantry staples count as present. The Ingredient catalog makes this match deterministic, which is an advantage over a pure model answer.
3. **A deck for today.** The same card deck as Quick picks, limited to feasible Recipes and to today's Occasion (Weekday or Weekend). Each member answers on the own phone. The first Match is tonight's dish.
4. **Without fridge input** the deck still works: Cook-soon list first, then Try queue Recipes that fit the weekday and were saved long ago ("you saved this 4 months ago").
5. **Later, with a user base:** Recipes that other Households saved and that fit the fridge. Limit this to the Source link and facts, not to copied text, images, or video (risk 9 in section 5). It needs many Households first.

No shopping list is needed for this path. A small "missing: 2 items" line per card is enough at the start.

Effort (estimate): 2 to 3 weeks for Use-now ingredients by text and voice, the feasibility order, and the deck for today.

### Ramp-up, owner's direction: browse Recipes that exist on the platform

_Owner's decision after the first draft of this section: no bulk import at the start. A Household builds its collection with care, one Recipe at a time. A new Household finds inspiration in Recipes that already exist on the platform and adds the ones it likes. The bulk routes below stay as a later option._

**The idea:** a "Discover" area. A member browses Recipes, filters them (course, cuisine, Occasion, diet, Use-now ingredients), and adds one to the own Try queue with one tap.

**The open question is where these Recipes come from.** Recipes that other Households captured contain text, images, and video of third parties. To show them to other users is the public sharing that section 5 marks as a blocker (risk 9). Four ways to fill the area, in order of legal safety (inference, not legal advice):

1. **Pointers, not copies.** A Discover card holds the title, the creator's name, the Source link, the facts (times, course, cuisine, diets, Ingredients), and the official embed of the post or the image address of the Source. "Add" starts a normal Capture for that Household. Each Household so makes its own copy by its own action, and Foodorio publishes no captured text. The glossary's Source and Discovery Source already fit this model.
2. **Recipes that members wrote themselves** ("Write a recipe"), shared by choice.
3. **Creators who opt in.** A food creator lets Foodorio show their Recipes, and each card links back. This turns the creator channel of section 4 into content supply.
4. **Openly licensed recipes**, for example from collections under a Creative Commons licence. Quality and licence need a check per collection.

**What else the area needs:**

- **Consent of the Households.** Household content is private today (ADR-0002). "Saved by 12 Households" needs an opt-in and must not show who saved what.
- **A seed.** With one Household the area is empty. A start of 200 to 500 pointers is enough for browsing (estimate). Sources for the seed: the owner's library, the friends-test Households with their consent, and 5 to 10 creators.
- **Curation.** A small hand-picked set per week ("new this week", "quick on a Tuesday") fits the pitch better than an endless feed.

**How rivals do it:** ReciMe has a Discover area with "Search by Ingredients". Pepper has a social feed and public profiles. So the area is not a difference by itself. The difference stays the path after the tap: Try queue, deck, Match, Cooking, keep or discard.

**Fit with the "today" decision:** the deck for today can end with 2 or 3 Discover cards: "not in your collection yet, but it fits your fridge".

Effort (estimate): 2 to 3 weeks for pointer cards, "Add" as a Capture, an opt-in, and a hand-curated seed.

**Question for the lawyer's agenda:** is a public card with title, facts, Source link, and official embed acceptable, and which image may it show?

### Later option: bulk routes for a new Household

A check of official export routes on 2026-12-13 gave this picture. Several help pages were not readable; the marked points need a test on a real device.

| # | Route | What the source gives | State of proof | Fit |
|---|---|---|---|---|
| 1 | **WhatsApp chat export** | A text file with all messages of one chat, links included ("Without media") | Official steps exist. The function was removed in Germany about 2020/2021; a 2026 guide describes it as available. **Test on a German phone.** | Best fit to the story: "import the chat where you sent each other recipes". Both partners' links arrive at once. |
| 2 | **Instagram data export** | `saved_posts.json` and `saved_collections.json` with the post address and the save date; no caption | Structure from a third-party article (2026-11). Delivery time unclear: minutes to hours for small exports, up to 30 days named in one source. | Strong, but the wait breaks the first session. Offer it as "do this now, your Recipes arrive later". |
| 3 | **Paste many links** | Any list of links from Notes, a chat, or bookmarks | No dependency | Cheapest to build. Build first. |
| 4 | **Libraries of other apps** | Paprika (`.paprikarecipes`), Mela (`.melarecipes`), Recipe Keeper (zip) are documented files | Documented by other importers | Wins users who leave these apps. No ReciMe export was found; this fits the "your recipes are yours" promise. |
| 5 | **TikTok data export** | "Favourite Videos" with date and video link | Official developer page | Same pattern as Instagram, when TikTok is a Source |
| 6 | **Several links in one share** | An iPhone share extension can accept more than one link | Apple reference; behaviour needs a device test | Only with a native app |
| 7 | **YouTube playlists** | Google Takeout gives playlists as CSV with video IDs | Official schema page; "Watch later" not confirmed | Later |
| 8 | **Cookidoo collections** | No public link for a collection or the bookmark list was found | Not verified (Vorwerk help returned 403) | One Recipe at a time for now |

Not possible today: sharing a whole Instagram collection or several saved posts to another app. Only collaborative collections can be shared, and only inside Instagram.

**How to keep a bulk import cheap and safe:**

- Create each link as a link-only Recipe at once, and read it in the background. The glossary already allows a Recipe that is only a link to its Source, and "Capture again" reads it later.
- Cost: 200 links at about 0.005 to 0.02 USD each are 1 to 4 USD per new Household, once. Cap the free plan, or read only the first 30 at once and the rest when a member opens them.
- Rivals state that they do no bulk saving (ReciMe's copyright article). 200 fetches of Instagram pages in a row look more like automated collection than one Capture does. Spread the reads over time and put this point on the lawyer's agenda.
- A bulk import fills the Try queue with unchecked Recipes. Let the first Quick picks deck do the curation: "keep" or "not for us" for each imported Recipe. This is also the first shared experience of the pitch.

**Suggested order:** paste many links, then WhatsApp chat export (after the device test), then Instagram data export, then files of other apps.

Sources for this section: https://developers.tiktok.com/doc/data-portability-data-types , https://whatsapp.com/faq/en/android/23756533 , https://t3n.de/news/whatsapp-entfernt-fuer-deutsche-1238327/ , https://www.schieb.de/whatsapp-chatverlaeufe-exportieren , https://help.instagram.com/181231772500920 (body not readable), https://contextbolt.com/blog/instagram-saved-posts/ , https://developers.google.com/data-portability/schema-reference/youtube , https://docs.tandoor.dev/features/import_export , https://docs.recipesage.com/docs/tutorials/settings/import/mela/ , https://developer.apple.com/Library/mac/documentation/General/Reference/InfoPlistKeyReference/Articles/AppExtensionKeys.html .

---

## 8. ReciMe's business model, and the owner's decisions (added 2026-12-14)

Sources: ReciMe's help centre, store pages, founder statements in SmartCompany, and 2,424 App Store reviews (see section 6). Not verified: subscriber numbers, the exact monthly price, current revenue.

### How ReciMe earns money

- **One subscription, "ReciMe Plus".** No one-time purchase and no lifetime plan were found. The wish for one is the largest complaint group (171 of 2,424 reviews).
- **Price:** 39.99 USD per year in the US (help centre). In the German store about 35 to 40 EUR per year and 5,99 EUR, most likely per month; the store does not label the periods. One German reviewer reports a lower price on Android.
- **No ads in the app** were found. ReciMe buys ads; it does not sell ad space.
- **Possible second income:** "Grocery Checkout" hands the list to Instacart, Kroger, and Walmart in the US. A commission is likely. This is an inference.
- **Reported revenue:** more than 1 million USD per month since January 2025, and about 2.78 million USD in 30 days in late 2026 (36kr with AppMagic data, secondary).

### Where the paywall stands

1. **At the first start:** a screen with a 7-day free trial of the yearly plan. The trial runs through the App Store and turns into a paid year unless the user cancels. Reviewers in 4 countries say they could not skip the screen.
2. **In daily use:** the free plan allows 5 saves per 7 days, counted from the day of sign-up, for every kind of import. A slot counts only when the user saves.
3. **Free:** cookbooks, tags, search, the meal plan for one week, the grocery list.
4. **Plus:** unlimited imports, nutrition, scaling and unit conversion, the AI week plan, the chat in a recipe, PDF and print, bulk import of a creator's recipes. Cook mode is Plus in two help articles.
5. **After a cancellation** the saved recipes stay. Some reviewers still fear to lose them, because no full export exists.

### Why people pay

- **The limit hits at the moment of highest wish:** the sixth save of the week, directly after a tap on "share" in Instagram.
- **The trial converts by inertia.** 117 reviews report a charge they did not expect. This brings income and 1-star reviews at the same time.
- **The paid parts are chosen on purpose.** The founders said that paid functions must not hurt how the app spreads. Free users keep sharing; heavy savers pay.
- **ReciMe charges for the intake, not for the kept library.** The comparison with playlists in a music service fits only in part: the growing library keeps people in the app, but the money comes from new imports.

### How ReciMe grows

- Creators and paid ads: about 296 live Meta ads in September 2026 (third-party tracker); 21 of 39 sampled UK ads carried a paid-partnership label.
- An ambassador programme without a follower minimum; the commission rate is not published.
- An own TikTok account with about 212,800 followers (search snippet, not verified).
- A job listing for a German-language recipe micro-creator shows the next market.

### The owner's decisions (2026-12-14)

| Topic | Decision | Note |
|---|---|---|
| **Gate** | Like ReciMe: a limit on new Captures on the free plan. The first 7 days are full, so a new Household can build its collection. Build it later. | The gate matches the cost: Captures are the part that costs model money. Difference to ReciMe to keep in mind: ReciMe's full week is a trial that turns into a paid year. A full first week without a payment method avoids ReciMe's largest complaint group. |
| **Kept library** | Not gated. | |
| **Export** | Not at the start. The library keeps members in the app. Add it if members complain. | Point for the lawyer's agenda: the GDPR gives a right to receive the data a person provided (Art. 20). How far this reaches for captured Recipes is a legal question. A simple export on request may be a duty in any case. |
| **Shopping list** | Not needed by the owner. Plan it for a larger rollout. | ReciMe gives it away free, and its users praise it. |
| **More Sources** | Add one by one when needed (TikTok, YouTube, Facebook, Pinterest). | Text and link first; Stored video stays a private-use function (section 5). |
| **Translation** | In work. | |
| **Unit conversion** | Future enhancement. Today a hint only. | |
| **Nutrition** | Only where the Source states it, for example Cookidoo. No model guesses. | ReciMe's reviews report wrong values (28 mentions). This fits the Estimate rule: never an invented amount. |
| **Chat in the Recipe** | No. | |
| **Ingredient substitutes** | New idea for the map, after the private release: a menu on each Recipe ingredient with "Propose substitutes". | The glossary keeps substitutes apart from Ingredients and Ingredient aliases. The function needs its own term. The Ingredient catalog can hold checked substitutes, so common ones need no model call. |
| **"Today" deck** | Low priority. The Cook-soon list and the ingredient search cover the need. | Cheaper idea: a weekly reminder with three Recipes that the Household saved and never cooked. Not decided. |
| **Bulk import** | Not at the start. Discover area with platform Recipes later (section 7). | |

These ideas are also on the map, [issue 30](https://github.com/danielgriese/foodorio/issues/30), under "Not yet specified".

---

## 9. Ideas for an own channel on Instagram and TikTok (added 2026-12-14)

**Goal:** traction of Foodorio's own, without a user base yet. **Limits set by the owner:** the owner stays faceless and films no own cooking. Generated content is allowed as an experiment.

### What not to post

**No montage of Stored videos.** A public post with clips of other creators' videos is republication. The private-copy rule covers no public post. The platforms remove such posts on a creator's report, and repeated reports can close the account. It also turns creators into opponents; in 2021 food bloggers forced the site Recipeasly offline within hours. This is a reading of the sources in section 5, not legal advice.

### Faceless formats, ranked

1. **The app in action.** A screen recording with text or a voice: share a reel, the Recipe appears, two members vote, a Match. It is faceless by nature. ReciMe's ads work this way; all 39 sampled ads were video. Show an own Recipe or a partner creator's reel on the screen, not a stranger's.
2. **Useful cards from Foodorio's own knowledge.** Picture series such as "5 substitutes for red curry paste" or "what Weekday dinners need under 30 minutes". They come from the Ingredient catalog and the planned substitutes function. People save such posts, and they need no video and no user base.
3. **Curation with the platforms' own functions.** A weekly theme ("Asian week") as a series of shared posts: reshare to a story, Remix on Instagram, Stitch or Duet on TikTok, each with the creator tagged. The platform shows the original and credits the creator, where the creator allows it.
4. **Paid partnerships with small creators.** The creator posts an own recipe and shows how to save it in Foodorio. 21 of 39 sampled ReciMe ads carried a paid-partnership label. This needs a budget, not a face.
5. **Clips from the friends-test Households**, with their consent: hands and a pan, no faces. "Saved 4 months ago, cooked tonight" is the pitch as a video.

### The chicken-and-egg problem with data posts

"Most liked Recipes of the week" or "most cooked this week" need many Households. Before that:

- **Present it as curation, not as statistics.** "Our test kitchens' three favourites this week" is honest with 5 to 8 Households. Do not show invented numbers.
- **Start the data posts when they carry weight,** for example from 100 active Households. Use the pointer model of section 7: the post links to the creator's original.
- **Each post needs the Households' consent** for the use of combined data (section 7).

### Generated video, as an experiment

- **Risks named before:** generated food looks slightly wrong, the platforms require a label for realistic generated content, and Kitchen Stories gets 1-star reviews for AI images.
- **A form that avoids the worst of it:** clearly drawn or animated pictures instead of fake photo-real food, for a Recipe that the owner or a member wrote. Label it as generated.
- **Run it as a test with a stop rule:** 10 generated posts against 10 posts of format 1 or 2 in the same 4 weeks. Compare saves, profile visits, and taps on the link. Stop the generated posts if they reach less than half of the other format.

### When to start

- **Now:** reserve the account names. Collect clips and screenshots in the friends test.
- **With a waitlist page:** formats 2 and 3, about 3 posts per week. A channel needs months of steady posts; this is time that the product does not get.
- **With one-tap saving (native share entry):** formats 1 and 4, and the link in the bio to the app. Without one-tap saving, a viewer who follows the link meets the Shortcut setup and leaves.

Sources: section 6 and 8 for ReciMe's ads and growth; section 5 for the copyright and platform rules; https://www.plagiarismtoday.com/?p=34981 for Recipeasly (search snippet).

---

## Sources

All fetched 2026-12-13. The detailed notes with one source per fact are in the shared session notes (`market-research-*.md`, outside the repository).

**Rival apps**
- Paprika: https://www.paprikaapp.com , https://apps.apple.com/de/app/paprika-rezept-manager-4/id1303222868
- Mela: https://mela.recipes , https://apps.apple.com/de/app/mela-recipe-manager/id1548466041
- Pestle: https://pestlechef.app , https://pestlechef.app/terms , https://apps.apple.com/de/app/pestle-rezeptmanager/id1574776971 , https://techcrunch.com/2024/11/25/pestle-recipe-app-can-now-save-dishes-from-tiktok
- Crouton: https://crouton.app , https://apps.apple.com/de/app/crouton-kochbegleiter/id1461650987
- Recipe Keeper: https://recipekeeperonline.com , https://apps.apple.com/de/app/recipe-keeper/id974683711
- Umami: https://umami.recipes/faq , https://apps.apple.com/de/app/umami-rezeptmanager/id1597523594
- Samsung Food: https://apps.apple.com/de/app/samsung-food/id1133637674 (samsungfood.com returned HTTP 403)
- ReciMe: https://recime.app , https://recime.app/help/en/articles/11596425-import-from-instagram , https://recime.app/help/en/articles/11596213-recipe-saving-on-recime-and-copyright , https://apps.apple.com/de/app/recime-rezepte-essensplaner/id1593779280
- ReciMe growth: https://www.smartcompany.com.au/startupsmart/news/recime-sizzles-jumping-20000-400000-users-in-2023/ ; eu.36kr.com report of 2026-11-12 (secondary)
- Flavorish: https://flavorish.ai , https://apps.apple.com/de/app/flavorish-save-any-recipe/id6478546136
- Honeydew: https://honeydewcook.com , https://honeydewcook.com/support/en/using-the-app/how-to-view-original-source , https://honeydewcook.com/support/en/using-the-app/household-sharing , https://apps.apple.com/de/app/honeydew-rezepte-kochbuch/id6714449541
- CookBook App: https://cookbookmanager.com/pricing , https://help.cookbookmanager.com/en/article/how-to-import-recipes-from-instagram-1vj0rig/ , https://www.cookbook.company/policies/terms
- Deglaze: https://www.deglaze.app , https://www.deglaze.app/terms , https://apps.apple.com/de/app/deglaze-cooking-simplified/id6443578246
- Pepper: https://www.peppertheapp.com/faq , https://www.peppertheapp.com/terms
- Miso: https://apps.apple.com/de/app/miso-recipe-keeper/id6756516262
- Choosy: https://apps.apple.com/de/app/id1577201493 ; Was kann ich essen?: https://apps.apple.com/de/app/id6742485790 ; körbchen: https://apps.apple.com/de/app/id1193354063 ; Bring!: https://apps.apple.com/de/app/id580669177
- Chefkoch: https://apps.apple.com/DE/app/id478618165 ; KptnCook: https://apps.apple.com/de/app/id795495986 ; Kitchen Stories: https://apps.apple.com/de/app/id771068291
- Reviews: Apple review feeds, pattern `https://itunes.apple.com/<country>/rss/customerreviews/page=1/id=<app id>/sortby=mostrecent/json`
- Mealie: https://api.github.com/repos/mealie-recipes/mealie ; Tandoor: https://api.github.com/repos/TandoorRecipes/recipes

**Cookidoo and Vorwerk**
- Terms of use: https://cookidoo.de/consent/web/documents/de-DE/latest/tos
- Price and FAQ: https://www.vorwerk.com/at/de/c/home/service/thermomix/haeufige-fragen/faq-cookidoo ; listing: https://apps.apple.com/de/app/id714004506
- Import: https://cookidoo.com.au/foundation/en-AU/articles/learn-about-importing-recipes
- 2025 figures: https://www.sttinfo.fi/tiedote/72062836/the-strength-of-direct-sales-and-a-global-community-vorwerk-increases-2025-revenue-to-a-record-eur-36-billion?publisherId=69820978 ; https://www.vorwerk-group.com/en/newsroom/annual-report-2025
- Third-party tool: https://cookidrop.pages.dev/

**Market size and benchmarks**
- Destatis households: https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Bevoelkerung/Haushalte-Familien/Tabellen/1-1-privathaushalte-haushaltsmitglieder.html ; families: https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Bevoelkerung/Haushalte-Familien/Tabellen/2-1-familien.html
- iOS share in Germany: https://gs.statcounter.com/os-market-share/mobile/germany
- RevenueCat report: https://www.revenuecat.com/state-of-subscription-apps/
- Show HN rules: https://news.ycombinator.com/showhn.html

**Prices**
- Vercel: https://vercel.com/pricing , https://vercel.com/docs/plans/pro-plan ; Neon: https://neon.com/pricing
- Google Cloud Storage: https://cloud.google.com/storage/pricing ; Cloud Run: https://cloud.google.com/run/pricing
- Gemini API: https://aistudio.google.com/docs/pricing ; terms: https://aistudio.google.com/docs/terms
- Stripe: https://stripe.com/de/pricing ; Paddle: https://www.paddle.com/pricing
- Apple: https://developer.apple.com/app-store/small-business-program/ , https://developer.apple.com/programs/ ; Google Play: https://support.google.com/googleplay/android-developer/answer/112622

**Platform rules and law**
- Instagram terms (archive copy, effective 2025-01-01): https://raw.githubusercontent.com/OpenTermsArchive/pga-versions/main/Instagram/Terms%20of%20Service.md ; live page https://help.instagram.com/581066165581870 was not readable
- Meta: https://developers.facebook.com/devpolicy/ , https://developers.facebook.com/terms/ , https://developers.facebook.com/docs/instagram-platform/oembed , https://developers.facebook.com/docs/features-reference/meta-oembed-read
- Meta v. Bright Data (secondary): https://techcrunch.com/2024/01/24/court-rules-in-favor-of-a-web-scraper-bright-data-which-meta-had-used-and-then-sued
- TikTok terms: https://www.tiktok.com/legal/page/eea/terms-of-service/en ; YouTube terms: https://www.youtube.com/t/terms?hl=en&gl=DE
- UrhG: https://www.gesetze-im-internet.de/urhg/__2.html , `__44b.html` , `__53.html` , `__72.html` , `__87b.html` , `__95a.html` (same path)
- youtube-dl hosting case (secondary): https://heise.de/-10181247
- OLG Hamburg on text and data mining, 2025-12-10: https://justiz.hamburg.de/resource/blob/1126574/2495057737fed4883eec42dce4d2430b/ki-und-urheberrecht-hanseatisches-oberlandesgericht-weist-berufung-zurueck-data.pdf
- Recipe and photo cases (secondary): https://www.e-recht24.de/urheberrecht/8208-abmahnung-rezepte-kochbuch.html , https://www.wbs.legal/urheberrecht/bgh-zur-haftung-eines-betreibers-von-rezeptsammlungen-fuer-widerrechtlich-genutzte-fotos-8726/
- Digital Services Act: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32022R2065
- Operator duties: https://www.gesetze-im-internet.de/ddg/__5.html , https://www.gesetze-im-internet.de/bgb/__312k.html , https://www.gesetze-im-internet.de/bgb/__356a.html , https://www.gesetze-im-internet.de/ustg_1980/__19.html , https://www.bzst.de/DE/Unternehmen/Umsatzsteuer/One-Stop-Shop_EU/one_stop_shop_eu_node.html
- Apple guidelines: https://developer.apple.com/app-store/review/guidelines/ ; EU terms: https://developer.apple.com/support/dma-and-apps-in-the-eu/
- WebKit: https://bugs.webkit.org/show_bug.cgi?id=194593 , https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- Google Play policy: https://support.google.com/googleplay/android-developer/answer/9888072

**Earlier research in this repository:** `docs/research/instagram-capture.md`, `instagram-video.md`, `instagram-video-file.md`, `cookidoo-capture.md`.

**Not verified (main gaps):** Reddit threads for all apps; Mealime; Thermomix and Cookidoo numbers for Germany; sizes of German Facebook groups and creator accounts; Instagram user count in Germany; whether any rival stores video; the live Instagram terms page; full texts of the court decisions marked "secondary"; the Cloud Storage price for Frankfurt; the current Apple fee table for the EU.
