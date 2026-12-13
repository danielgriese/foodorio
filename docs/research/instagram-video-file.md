# Keep the Instagram video file: what works, tested

_Researched 2026-12-13 for [danielgriese/foodorio#54](https://github.com/danielgriese/foodorio/issues/54). This is a technical feasibility test, not legal advice. The decision stays with the owner._

Markers:

- **[confirmed]** — seen in a real test on 2026-12-13.
- **[not confirmed]** — from documentation, reasoning, or not testable here.

## Answer

1. **No extra tool is needed for the file.** The public embed page that the Capture already fetches holds a direct `video_url`. A plain fetch with Foodorio's honest User-Agent returns a 720p H.264/AAC MP4 that an iPhone can play. **[confirmed]** for all four example posts.
2. **yt-dlp also works without a login,** today, on all four posts, twice. It picks a 1080p VP9 file by default, which is 2× larger and less safe on iPhone. **[confirmed]**
3. **The vision model picks a good cover frame** from 6 or 12 evenly spaced frames. Both picks showed the plated dish. **[confirmed]** on one reel.
4. **The open risk is not technical.** It is Instagram's terms, and whether Instagram serves the embed page to Vercel's data-centre IPs. **[not confirmed]** from Vercel.

Recommendation: read `video_url` from the embed page at Capture, stream the MP4 into Vercel Blob as it is, and let the model pick a cover frame. A failed video step never fails the Capture. Details in [Recommendation](#recommendation).

## How it was tested

- Developer Mac (Apple silicon), residential network in Germany. No Instagram login, no cookies, no proxy, no impersonation.
- Tools in a throwaway virtualenv in the session scratch folder (removed afterwards): `yt-dlp 2026.12.12` and `imageio-ffmpeg 0.8.2` (a pip wheel that bundles a static `ffmpeg 9.0`). Nothing was installed system-wide. Homebrew `ffmpeg` was not used.
- Downloads: 7 video files in total, spaced 30–60 s apart. All were deleted after the measurements. Two still frames are kept in the scratch folder as evidence, none in the repo.
- Frame pick: the repo's AI SDK (`ai` 7.1.5, `@ai-sdk/openai` 4.0.134) and the repo's model `gpt-6.1-terra` (the `EXTRACTION_MODEL_ID` default; `.env` sets no override).

## 1. yt-dlp without a login

Command (per post): `yt-dlp --ignore-config --no-cache-dir --playlist-items 1 <url>`. The carousel was limited to its first slide so it counted as one download.

| Post | Run 1, 09:11 UTC (download) | Run 2, 09:16 UTC (metadata only) | Run 3, 09:19 UTC |
| --- | --- | --- | --- |
| `reel/DdWIAkGNY0f` (66.1 s) | OK, 9.4 s. 34.6 MB, 1080 × 1920, VP9 60 fps + HE-AAC | OK, 4.6 s, same formats | — |
| `reel/DeRU3HMgmPh` (57.7 s) | OK, 9.4 s. 25.8 MB, 1080 × 1920, VP9 60 fps + HE-AAC | OK, 2.9 s | OK, 6.8 s, format `1`: 17.0 MB, 720 × 1280, **H.264** 30 fps + HE-AAC |
| `reel/DeGjIR_NbDZ` (172.1 s) | OK, 19.7 s. 87.2 MB, 1080 × 1920, VP9 60 fps + HE-AAC | OK, 4.7 s | — |
| `p/DgAJBcUkYD8` (carousel, 6 items) | OK, 4.9 s. Item 1 (`DgAI9vNjep9`): 0.4 MB, 1.0 s, 1080 × 1454, VP9 30 fps | OK, 3.3 s | — |

All **[confirmed]**. Notes:

- Instagram never asked for a login and never sent HTTP 429 in these runs. **[confirmed]**
- Every run printed `WARNING: [Instagram] <id>: No CSRF token set by Instagram API`. The download still worked. **[confirmed]**
- yt-dlp's default is the best DASH pair: VP9 video and AAC audio, merged by ffmpeg. It also lists progressive MP4 formats `1`, `2`, `3`. Format `1` is the same 720p H.264 file the embed page exposes. **[confirmed]** for `DeRU3HMgmPh` and `DdWIAkGNY0f`.
- A fourth, metadata-only check at 09:23 UTC on `DdWIAkGNY0f` and the carousel also succeeded. **[confirmed]**
- "Stable" here means 3–4 runs in 12 minutes from one home IP. Stability over weeks, at other IPs, or after many requests is **[not confirmed]**.

## 2. What the embed page already exposes

The Capture fetches `https://www.instagram.com/p/<shortcode>/embed/captioned/` (`src/extraction/adapters/instagram.ts`). The same request with the same headers (`user-agent: Mozilla/5.0 (compatible; RecipeCapture/1.0)`, `accept-language: de,en;q=0.8`):

| Post | Embed page | `data-media-type` | `video_url` entries | Other fields in the embedded JSON |
| --- | --- | --- | --- | --- |
| `DdWIAkGNY0f` | 200, 240 KB, 1.05 s | `GraphVideo` | 1 | `video_duration` 66.105, `dimensions` 720 × 1280 |
| `DeRU3HMgmPh` | 200, 240 KB, 0.58 s | `GraphVideo` | 1 | `video_duration` 57.676 |
| `DeGjIR_NbDZ` | 200, 245 KB, 0.69 s | `GraphVideo` | 1 | `video_duration` 172.133, `dimensions` 1215 × 2160 |
| `DgAJBcUkYD8` | 200, 303 KB, 0.55 s | `GraphSidecar` | 6 (one per video slide, 1–9 s each) | `is_video` false on the post |

All **[confirmed]**.

How the URL looks and behaves:

1. **Where:** a JSON string inside a script, escaped twice (`video_url\":\"https:\\\/\\\/instagram.fbru5-1.fna.fbcdn.net\/...mp4?...`). Unescape `\\/`, `\/` and `\"`, then match `"video_url":"(https://[^"]+)"`. **[confirmed]**
2. **What:** a progressive MP4. The `efg` parameter decodes to `vencode_tag: xpv_progressive.INSTAGRAM.CLIPS.C3.720.dash_baseline_1_v1`. **[confirmed]**
3. **The file:** H.264 High, 720 × 1280, 30 fps, HE-AAC stereo, `moov` before `mdat` (fast start). `DdWIAkGNY0f`: 16.2 MB in 3.2 s. `DeGjIR_NbDZ`: 46.1 MB in 10.3 s. **[confirmed]**
4. **A plain honest fetch works:** HTTP 200, `content-type: video/mp4`, `accept-ranges: bytes`, a `Range` request returns 206. No cookie and no Referer needed. **[confirmed]**
5. **CORS on the CDN file:** `access-control-allow-origin: *` and `cross-origin-resource-policy: cross-origin`. **[confirmed]**
6. **Validity:** the URL is signed. The `oe` parameter is the expiry as hex Unix time. The four posts showed 32–36 hours from the fetch. A changed `oe` returns `403 URL signature expired`. A second embed fetch 20 minutes later gave a different URL with the same expiry. **[confirmed]** The real lifetime was not waited out; the 32–36 h figure is read from `oe`. **[not confirmed]** that the CDN honours it to the minute.
7. **Practical rule:** fetch the file in the same Workflow run as the embed page, within minutes. Never store the CDN URL.

## 3. Where it could run

| Place | Fits? | Facts |
| --- | --- | --- |
| **Vercel Function / Workflow step** (embed `video_url` path) | Likely | No binary needed: one `fetch` and a streamed `put()` to Blob. Limits: 300 s on Hobby, 800 s on Pro; 2 GB memory on Hobby; 4.5 MB applies to request and response bodies, not to a fetch the function makes ([Vercel Functions limits](https://vercel.com/docs/functions/limitations)). A 172 s reel (46 MB) took 10 s here. **[not confirmed]** on Vercel. **Unknown:** whether Instagram serves the embed page and the CDN file to Vercel IPs in `fra1`. |
| **Vercel Function with yt-dlp** | Poor | yt-dlp is Python plus an ffmpeg binary for the DASH merge. Python functions allow 500 MB, Node 250 MB ([limits](https://vercel.com/docs/functions/limitations)). It is a second runtime next to the Next.js app, with the same IP question. yt-dlp issue [#17156](https://github.com/yt-dlp/yt-dlp/issues/17156) (July 2026) reports Instagram working locally but not "in sandbox environment". **[not confirmed]** |
| **Vercel Sandbox** | Possible, heavy | A Linux microVM where you can install Python and ffmpeg. Hobby: 5 CPU-hours and 5,000 creations per month, 45 min per session. Pro: $0.128 per CPU-hour ([Sandbox pricing](https://vercel.com/docs/sandbox/pricing)). Same data-centre IP question. **[not confirmed]** |
| **Small worker at home** (Mac, Raspberry Pi, NAS) | Yes | Residential IP, like these tests. Design below. **[confirmed]** that the download works from a home IP; the worker itself was not built. |
| **In the member's browser** | No | The Foodorio page cannot read the embed HTML: instagram.com sends no `access-control-allow-origin` and sends `cross-origin-resource-policy: same-origin` **[confirmed]**, and the iframe is cross-origin. |

Ffmpeg on Vercel (for frames or transcoding) would need a static Linux binary in the bundle, for example `ffmpeg-static` (about 70–80 MB). It fits under 250 MB. **[not confirmed]**; not tried.

### Simplest safe home worker

Use this only if Vercel IPs get refused.

1. The worker makes outbound HTTPS calls only. No open port, no tunnel.
2. Foodorio gets one secret: `VIDEO_WORKER_TOKEN` (a long random string, revocable). The worker sends it as `Authorization: Bearer …`.
3. Every 5 minutes, the worker calls `GET /api/video-jobs`. Foodorio returns at most 3 Recipes that need a video: `{ recipeId, permalink }`. Nothing else.
4. The worker fetches the embed page, reads `video_url`, and downloads the MP4 to a temp folder. Fallback: `yt-dlp -f 1` (the 720p H.264 format).
5. The worker asks Foodorio for an upload token (`POST /api/video-jobs/<id>/upload`). Foodorio uses `@vercel/blob/client` `handleUpload` to issue a client token for one pathname, `video/mp4` only, with a size cap (for example 80 MB).
6. The worker uploads straight to Blob with that token, then calls `POST /api/video-jobs/<id>/done`. It deletes the temp file.
7. The worker never holds Blob credentials, database credentials, or an Instagram login. Foodorio can revoke the token at any time.

Effort: ~1 day for the endpoints and ~half a day for the worker script. A laptop worker only runs when the laptop is awake, so videos arrive late, not never.

## 4. Third-party downloader websites and Stacher

Downloader websites (the "paste a link, get the MP4" sites) offer no stable API, and their HTML changes or the site disappears without notice. Every Recipe link Foodorio sent would go to an unknown operator. The sites live on ads and pop-ups, a known malware vector, and their own terms usually forbid automated use. Stacher is a desktop GUI for yt-dlp: it adds nothing that yt-dlp alone does not do, and it cannot run unattended. **Verdict: do not use either.** Not tested on purpose.

## 5. Storage and playback

### Bytes per video, measured

| Variant | Size per minute | Source |
| --- | --- | --- |
| Embed `video_url`, 720p H.264, kept as it is | 14.7 MB (66 s reel), 16.1 MB (172 s reel) | **[confirmed]** |
| yt-dlp default, 1080p VP9 60 fps | 31–36 MB | **[confirmed]** |
| Re-encoded: 720p H.264 CRF 28, max 1.2 Mbit/s, AAC 96 kbit/s, fast start | 9.8 MB (9.4 MB for 57.7 s) | **[confirmed]**; 7.7 s on this Mac |

### Projection on Vercel Blob

Assumption: an average reel of 90 s. Storage costs $0.023 per GB-month on Pro (the price used in Vercel's own pricing example). Hobby includes 1 GB of storage and 10 GB of transfer, and Blob stops when the limit is passed ([Vercel Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing)).

| Recipes with a video | Kept as it is (~23 MB each) | Re-encoded (~15 MB each) |
| --- | --- | --- |
| 100 | 2.3 GB → about $0.05 per month on Pro; over the Hobby limit | 1.5 GB → about $0.03 per month; over the Hobby limit |
| 500 | 11.5 GB → about $0.26 per month on Pro | 7.4 GB → about $0.17 per month |

- On Hobby, the 1 GB limit holds about 40 videos kept as they are. **[confirmed]** arithmetic; the plan Foodorio runs on is for the owner to state.
- Data transfer: two people playing each video a few times is a few GB per month. Pro bills Blob transfer under "Flat Rate CDN"; the exact rate for `fra1` was **[not confirmed]** (the page shows "Regional"; its example uses $0.05 per GB in `iad1`).
- Recommendation: keep the embed file as it is. It is already H.264 at 720p. Re-encoding saves about 35% for cents per month, but it needs ffmpeg on the server. Add re-encoding only if the yt-dlp fallback (VP9 1080p) is used.

### Playback on iPhone

- `<video src="<blob url>" playsinline controls preload="metadata" poster="<cover image>">`. `playsinline` keeps the video in the page instead of the full-screen player. Muted autoplay also needs `muted`. **[not confirmed]** on a real iPhone.
- iOS Safari plays MP4 with H.264 and AAC, and it needs HTTP Range requests (206). The embed file is H.264/AAC with fast start. **[confirmed]**. iOS support for VP9 in MP4 is **[not confirmed]**; avoid it.
- Use the **direct Blob URL**, not `/api/media/file/<name>`. Foodorio's `staticHandler` in `src/media/vercel-blob-adapter.ts` always answers 200 with the full body and ignores `Range`. Safari may then refuse to play or seek. **[confirmed]** by reading the code; the Safari effect is **[not confirmed]**.
- Range support on public blob URLs: Vercel's Blob docs mention range requests for partial reads, but this was not read on a page or tested on Foodorio's store. **[not confirmed]**. Test one blob with `curl -r 0-1023` before slice 2.
- The `media` collection accepts `image/*` only (`src/media/media-storage.ts`). Videos need a separate upload collection (for example `videos`) or a plain Blob pathname stored on the Recipe. That is a migration.

## 6. Frame picker

### (a) Client-side `<video>` + canvas

- A canvas can read a frame only when the video is same-origin or served with CORS (`crossOrigin="anonymous"` plus `access-control-allow-origin`). Otherwise the canvas is "tainted" and `toBlob()` throws. **[confirmed]** browser rule.
- Vercel's public Blob docs do not say whether public blob URLs send `access-control-allow-origin`. **[not confirmed]**; no Foodorio blob was available to test.
- Same-origin through `/api/media/file/...` would avoid CORS, but that route has no Range support today (see above).
- Fit: good for "pause where you want, tap Use this frame". It needs a CORS check on one real blob first. About 1 day if CORS works.

### (b) Server-side ffmpeg candidates

Tested on `DdWIAkGNY0f` (the embed's 720p file, 66 s):

- **Even spacing:** 6 frames at the middle of 6 equal parts took 0.6 s in total; 12 frames the same way. **[confirmed]**
- **Scene change** (`select=gt(scene\,0.3)`): 44 frames in 66 s, 0.6 s. A reel cuts every 1–2 seconds, so the scene filter gives too many candidates to show a member. **[confirmed]** for this reel.
- Rule of thumb from this reel: the finished dish shows in the **first seconds (the hook)** and in the **last third**. Frame 1 of 6 (at 5.5 s) and frames 9–12 of 12 (47–63 s) show the plated dish. **[confirmed]** for this reel only.
- Needs ffmpeg where it runs (see section 3).

### (c) The model picks the frame

Script: 6 or 12 JPEGs at 360 px wide, numbered, in one `generateText` call with `Output.object` (`{ best, reason, scores[] }`). Prompt: "the finished, plated dish, clearly visible, sharp, with as little of the person, hands, or utensils as possible."

| Candidates | Pick | Was it good? | Time | Tokens | Cost at $1 / $5 per 1M in/out |
| --- | --- | --- | --- | --- | --- |
| 12 even frames | Frame 9 (46.9 s): plated potatoes, close, sharp; a hand and knife at the edge | **Yes.** It is the frame a person would pick. The next scores went to the other plated frames (7, 6.5, 6). | 9.3 s | 3,669 in, 443 out | about $0.006 |
| 6 even frames | Frame 1 (5.5 s): the plated dish from the hook shot | **Yes.** It is the best of the six; the cooking frames scored 1–4. | 7.6 s | 1,911 in, 305 out | about $0.004 |

All **[confirmed]**. Price of `gpt-6.1-terra` from [OpenAI pricing](https://developers.openai.com/api/docs/pricing). The AI SDK printed a deprecation warning for the `image` content part; the app should send a `file` part with `mediaType: "image/jpeg"`.

Best design: (b) plus (c). Extract 12 frames, let the model pick, store the pick as the Recipe image, and keep the other 11 as small JPEGs (about 30 KB each at 360 px) so a member can tap a different one. Fall back to the embed's thumbnail when anything fails.

## 7. Bonus for later: a transcript

- The video's speech often holds ingredients and steps the caption lacks. Extract the audio first (about 0.5 MB per minute at 64 kbit/s) so the upload is small.
- API: OpenAI `gpt-transcribe` at $0.0045 per minute, or `gpt-4o-mini-transcribe` at about $0.003 per minute ([OpenAI pricing](https://developers.openai.com/api/docs/pricing)). The AI SDK has `transcribe()` with the OpenAI provider. **[not confirmed]** that the SDK version in the repo supports `gpt-transcribe` by name.
- Cost per 90 s reel: about $0.007 for the transcript, plus about $0.005 for running the existing recipe extraction on the text. About **1 cent per video**.
- Not built.

## 8. Risks, plainly

1. **Instagram's terms.** They forbid collecting content by automated means without permission ([Instagram Terms of Use](https://help.instagram.com/581066165581870)). Meta's Developer Policies forbid using the platform to "import or back up" user content without permission ([Meta Developer Policies](https://developers.facebook.com/devpolicy/)). Reading `video_url` from the embed page and storing the file breaks both, with or without yt-dlp. The embed is licensed for display inside Instagram's player only. **[confirmed]** by reading the terms.
2. **German private copy (§ 53 UrhG).** A copy for private use by a natural person can be allowed. It is not allowed from an obviously unlawful source, and a third party (Foodorio's server) may make it only under conditions. Whether a server copy for one Household counts as private is open. The terms breach is separate from copyright. **Not legal advice; [not confirmed].**
3. **Breakage.** yt-dlp has had 30 Instagram issues opened in 2026 so far. One, [#17074](https://github.com/yt-dlp/yt-dlp/issues/17074) (June 2026), reports anonymous downloads stopping ("empty media response WITHOUT cookies"); it was closed about 16 hours later. The embed page's JSON shape is not a public contract either; it can change or vanish on any day. Expect a few weeks per year where the video step fails. **[confirmed]** issue count; frequency **[not confirmed]**.
4. **Blocking.** Repeated automated reads from one IP can lead to a login wall or a block of that IP. At two people's Capture rate (a few per day) this is unlikely. A home worker risks the home IP, not an Instagram account, because no account is used. **[not confirmed]**
5. **What a failure does to the app.** The video step must be a separate, optional Workflow step after `cacheDraftImage` in `src/workflows/capture-extraction.ts`. It catches every error and returns `null`. The Capture then finishes exactly as today: caption, thumbnail image, link, and the official embed. The Recipe shows the embed player when no stored video exists. A later "Fetch video again" action can retry while the post is public.
6. **Creator deletes the post.** Foodorio keeps a copy the creator withdrew. Decide whether that is wanted, or whether a monthly check should delete videos whose post is gone.

## Comparison

| Option | Works without login | Extra tool | Runs on Vercel | File for iPhone | Effort | Main risk |
| --- | --- | --- | --- | --- | --- | --- |
| **A. Embed `video_url` at Capture** | Yes **[confirmed]** | None | Probably **[not confirmed]** | H.264 720p as is | ~1 day | Terms; embed JSON can change; Vercel IP may be refused |
| B. yt-dlp in a Vercel Function | Yes **[confirmed]** at home | Python + ffmpeg | Unclear | Needs `-f 1` or re-encoding | ~2–3 days | Same, plus a second runtime and frequent updates |
| C. Vercel Sandbox with yt-dlp | Yes at home | Sandbox + yt-dlp + ffmpeg | Yes, data-centre IP | Same as B | ~2–3 days | Same IP question, more moving parts |
| D. Home worker (A, then yt-dlp fallback) | Yes **[confirmed]** | Small script | No; at home | H.264 720p | ~1.5 days | A device must be on; home IP risk |
| E. Downloader website / Stacher | — | Third party | — | Varies | — | Privacy, malware, no API; rejected |
| F. Keep today's flow (embed + screenshot upload) | Yes | None | Yes | Instagram's player | 0 | Video opens Instagram on iPhone |

## Recommendation

If the owner accepts the terms risk, build A in slices. Each slice ships on its own. Times assume the person who wrote the Capture Workflow.

1. **Fetch at Capture (~1 day).** In the Instagram adapter, read `video_url` and `video_duration` from the embed page it already fetches. Add a Workflow step "store video" after the image step. Stream the MP4 into Blob with `put(…, response.body, { contentType: "video/mp4" })`. Cap at 100 MB and 5 minutes of video. Skip carousels in the first version. Catch every error. Test it on a Preview deployment first: that is the moment that settles the Vercel IP question.
2. **Store and play (~1 day).** Add an optional video reference on the Recipe (a migration). On the Recipe screen, show `<video playsinline controls preload="metadata">` on the direct Blob URL, with the Recipe image as poster. Keep the embed as the fallback.
3. **Frame candidates (~1 day).** Add a static ffmpeg to the step. Extract 12 even frames, store them as small JPEGs, and add a "Choose cover from video" sheet. If ffmpeg on Vercel is a problem, do this in the browser with canvas when Blob CORS allows it (check first, ~1 hour).
4. **Model-picked cover (~half a day).** Send the 12 frames to `gpt-6.1-terra`, store the pick as the Recipe image when the current image came from Instagram's thumbnail. About $0.006 per Capture.
5. **Later: transcript (~1 day).** About 1 cent per video.
6. **Only if Vercel is refused: the home worker (~1.5 days).**

Total for slices 1–4: about 3.5 days.

If the owner does not accept the risk: keep F, and add a "Choose cover from a screenshot" hint on the Recipe edit screen.

## Questions only the owner can answer

1. Do you accept the breach of Instagram's terms for private Household use, knowing that it can stop working on any day?
2. Do Instagram Captures on the production deployment get the caption and image today? If yes, Vercel IPs can read the embed page, and slice 1 very likely works there.
3. Which Vercel plan runs Foodorio? Hobby's 1 GB Blob limit holds about 40 videos.
4. Should Foodorio keep a video after the creator deletes the post?
5. Video for carousels too, or reels only?
6. Is a home device always on (for the worker fallback), or is the laptop the only option?

## Sources

- Live tests on 2026-12-13 from a home network: 4 embed pages, 7 video downloads (2 from embed `video_url`, 5 with yt-dlp), 4 metadata-only yt-dlp runs, ffmpeg frame extraction and re-encoding, 2 model calls. Scripts and logs stayed in the session scratch folder.
- Code: `src/extraction/adapters/instagram.ts`, `src/sources/public-fetch.ts`, `src/media/media-storage.ts`, `src/media/vercel-blob-adapter.ts`, `src/collections/Media.ts`, `src/workflows/capture-extraction.ts`, `src/extraction/llm/index.ts`, `vercel.json`.
- [Vercel Functions limits](https://vercel.com/docs/functions/limitations), [Vercel Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing), [Vercel Blob public storage](https://vercel.com/docs/vercel-blob/public-storage), [Vercel Sandbox pricing](https://vercel.com/docs/sandbox/pricing), [OpenAI pricing](https://developers.openai.com/api/docs/pricing) (all read 2026-12-13).
- yt-dlp issues: [#17074](https://github.com/yt-dlp/yt-dlp/issues/17074), [#17156](https://github.com/yt-dlp/yt-dlp/issues/17156); search of 2026 issues with "Instagram" in the title.
- Earlier research: `docs/research/instagram-video.md`, `docs/research/instagram-capture.md`.
