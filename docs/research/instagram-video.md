# Instagram video in Foodorio: the official embed, tested

_Researched 2026-12-12 for [danielgriese/foodorio#51](https://github.com/danielgriese/foodorio/issues/51). This is a product and technical assessment, not legal advice._

Markers:

- **[confirmed]** — seen in a real test on 2026-12-12.
- **[not confirmed]** — reasoned, from documentation only, or not testable here.

## Answer

The official Instagram embed plays a reel inline, with sound, inside Foodorio. No Instagram login is needed. **[confirmed]** in Chromium at a 390px viewport. Foodorio now uses it on the Recipe detail screen, on Quick picks cards, and on the Capture review screen (`src/components/instagram-player.tsx`, `src/sources/instagram-embed.ts`).

Limits, all **[confirmed]**:

1. The video plays **once** per load. At the end, Instagram shows "Watch again on Instagram", which links out. Closing and reopening the player in Foodorio loads the embed again and plays it again.
2. A tap on a **photo** opens the post on instagram.com in a new tab. The embed has no viewer of its own for photos.
3. A `/p/` link can hold a photo, a carousel, or a video. The URL alone does not tell which.

## How it was tested

- Dev server on port 3113 with its own database, the trial Household, and three real Captures.
- Playwright Chromium with the iPhone 13 profile at 390 × 844, no Instagram cookies, residential network. Scripts stayed in the session scratchpad.
- Each test tapped Foodorio's play button, waited for the embed, tapped inside the embed, then read the `<video>` element inside the frame.
- Not tested: WebKit, a real iPhone, and the installed home-screen app. See "Needs a real iPhone".

## What the embed did, per post

| Post | Embed `data-media-type` | Foodorio label | What happened after a tap inside the embed |
| --- | --- | --- | --- |
| `reel/DdWIAkGNY0f` (@antonikocht, Fondant-Kartoffeln) | `GraphVideo` | "Play video" | Played inline. `muted: false`, `volume: 1`, 66 s, 720 × 1280. No login wall. At the end: "Watch again on Instagram". **[confirmed]** |
| `p/DgAJBcUkYD8` (@finntonry, Miso Butter Cod) | `GraphSidecar` (carousel, first slide a 1.1 s video) | "View post" | The first slide played and ended at once, then showed "Watch again on Instagram". A next-slide arrow is in the embed. No login wall. **[confirmed]** |
| `p/C0hLeD2MUmx` (@einfachbacken, photo only) | `GraphImage` | "View post" | The photo shows. A tap opened `instagram.com/p/C0hLeD2MUmx/` in a new tab. **[confirmed]** |

Heights Instagram reported for a 358px wide frame (a 390px screen minus 16px gutters): 656px for the reel, 690px for the carousel, 655px for the photo. **[confirmed]**

Instagram never asked for a login in these tests. Whether it does for other posts, regions, or many plays in a row is **[not confirmed]**.

## What the embed sends and needs

- **Height:** the embed page posts `{"type":"MEASURE","details":{"height":656}}` to the parent window. This is the message Instagram's own `embed.js` uses. Foodorio sizes the iframe from it and uses 640px until it arrives. **[confirmed]**
- **Media type:** the embed HTML marks the post with `data-media-type="GraphVideo" | "GraphImage" | "GraphSidecar"`. The Capture already fetches this page (`/embed/captioned/`). **[confirmed]** on 10 posts.
- **Sandbox:** `allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation`. The video plays with this set; "View profile", "Watch again", and photo taps open a new tab. No top navigation. **[confirmed]**
- **`referrerPolicy="no-referrer"`:** the embed still loads and plays. Instagram does not learn which Foodorio page showed it. **[confirmed]**
- **Nothing loads before the tap:** zero requests to Instagram hosts before the play button. **[confirmed]**
- **Foodorio's own headers:** no Content-Security-Policy, `frame-src`, or `X-Frame-Options` in `next.config.ts`, `vercel.json`, or middleware. Nothing blocks the iframe. **[confirmed]** by code search. The only CSP in the repo is `script-src 'none'` on media file responses (`src/media/vercel-blob-adapter.ts`), which does not apply to pages.
- **Instagram's headers:** with an iPhone User-Agent the embed has no `X-Frame-Options`. With a desktop Safari User-Agent from `curl`, Instagram sent `X-Frame-Options: DENY` and a 620 KB page without `data-media-type`. Desktop Chromium in the browser pane rendered the embed normally. **[confirmed]** for these two cases; the reason for the desktop Safari response is **[not confirmed]**.

## Media type without a migration

Foodorio cannot know that a `/p/` post is a video without data it does not store. Today's rule, from the URL alone:

- `/reel/`, `/reels/`, `/tv/` → "Play video" (always a video).
- `/p/` → "View post" (photo, carousel, or video).

A better label needs one stored value. The smallest change: an optional `mediaType` select on `sources` (`video`, `image`, `carousel`), filled by the Instagram adapter from `data-media-type`. It is an additive migration with no backfill; old Sources keep the neutral label until the next Capture. This was not built, because the task prefers no migration.

## Needs a real iPhone

These depend on WebKit on iOS and on the installed home-screen app. Chromium cannot show them.

1. **Inline play:** iOS Safari plays inline only when the page sets `playsinline`. The embed is Instagram's page, so this is Instagram's choice. If iOS opens the system full-screen player, playback still works; Foodorio's layout does not matter then.
2. **Sound:** the tap inside the frame is a user gesture, so sound should play. Check the ring/silent switch: iOS mutes web audio in silent mode for some players.
3. **Home-screen app:** an iframe works in standalone mode. A `target="_blank"` link from the embed ("View profile", a photo tap, "Watch again on Instagram") leaves the app and opens Safari or the Instagram app. Foodorio's own "Open in Instagram" link does the same.
4. **Scrolling inside the Quick picks card:** on the card the iframe fills the photo area (452px at 390 × 844) and the embed scrolls inside it. Check that a swipe on the frame scrolls the embed and does not feel stuck.
5. **Login wall from a phone network:** Instagram may treat mobile carriers differently.

## Later idea A: keep the video file

Not built. Facts for the decision:

- **Permission:** Instagram's Terms forbid automated collection without permission ([Instagram Terms of Use](https://help.instagram.com/581066165581870)). Meta's Developer Policies forbid using the platform "simply to display, import, or back up user content" without permission ([Meta Developer Policies](https://developers.facebook.com/devpolicy/)). A downloader breaks both. This is the blocker, not cost. See `docs/research/instagram-capture.md`.
- **Tool:** a downloader such as `yt-dlp` reads the post's video URL and fetches the file. Instagram often refuses anonymous downloads and then needs a logged-in account's cookies. Using a member's cookies on a server is a credential risk and can get that account blocked. **[not confirmed]** how often anonymous downloads work today; not tested on purpose.
- **Where it could run:** `yt-dlp` is a Python program plus `ffmpeg` for merging streams. A Vercel Function allows 250 MB uncompressed (5 GB with large functions, beta), 300 s on Hobby and 800 s on Pro, and a 4.5 MB response body ([Vercel Functions limits](https://vercel.com/docs/functions/limitations)). A 1-minute reel fits these limits, but the function must write the file straight to Blob, not return it. Vercel IPs are more likely to meet a login wall than a home network. **[not confirmed]**
- **Storage:** a 1-minute 720 × 1280 reel is about 10 to 25 MB at typical Instagram bitrates. **[not confirmed]**; no file was downloaded. Vercel Blob costs $0.023 per GB-month for storage and $0.05 per GB of data transfer (iad1 example); Hobby includes 1 GB of storage and 10 GB of transfer per month ([Vercel Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing)). 100 reels at 20 MB = 2 GB, about $0.05 per month on Pro.
- **Legal note for private copies:** a copy only for one private Household lowers the practical risk. It does not change Instagram's terms or the creator's copyright. German law allows some private copies (§ 53 UrhG), but not from an obviously unlawful source and not by a third-party service for the user without conditions. Treat it as the owner's own risk decision, and get advice before any shared or public use. **[not confirmed]**; not legal advice.

## Later idea B: a better cover image

1. **Works today:** the member plays the embed, pauses on the finished dish, takes a screenshot, crops it, and uploads it on Recipe edit with "Take or choose a photo" (`src/components/recipe-photo-actions.tsx`). No new code. The screenshot is the member's own upload of what they see.
2. **Frame extraction by Foodorio:** needs the video file (`ffmpeg` on the file, or the model on sampled frames). It depends on idea A and its permission question. A cross-origin iframe cannot be read by Foodorio's page, so there is no way to grab a frame from the embed. **[confirmed]** by the browser's same-origin rule.

## Sources

- Live tests on 2026-12-12: Foodorio dev server, Playwright Chromium (iPhone 13 profile, 390 × 844), the three posts above; embed HTML of 10 posts with `curl` and the repo User-Agent.
- Code: `src/extraction/adapters/instagram.ts`, `src/sources/instagram-embed.ts`, `src/components/instagram-player.tsx`, `next.config.ts`, `vercel.json`, `src/media/vercel-blob-adapter.ts`.
- [Vercel Functions limits](https://vercel.com/docs/functions/limitations), [Vercel Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing) (both read 2026-12-12).
- Earlier research: `docs/research/instagram-capture.md`, `docs/research/instagram-link-in-bio.md` §6.
