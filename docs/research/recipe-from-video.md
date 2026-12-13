# Read a Recipe from the Stored video

_Researched 2026-12-13 for [danielgriese/foodorio#58](https://github.com/danielgriese/foodorio/issues/58). Research only: no code was changed, no model API was called, nothing was installed. All costs are computed from published prices; none was measured. The decisions stay with the owner._

Markers:

- **[doc]**: stated on the cited page, fetched 2026-12-13.
- **[code]**: read in this repo or in `danielgriese/foodorio-video-downloader`.
- **[calc]**: my arithmetic from [doc] prices and stated assumptions.
- **[not tested]**: reasoning or expectation. No test was run.

## Answer

1. **Best first design: a mix, on the OpenAI stack that is already in use.** Cloud Run cuts a few frames and a small audio file out of the Stored video. A Workflow step transcribes the audio with `gpt-transcribe`, then one `gpt-6.1-terra` call reads transcript + frames + caption into the existing recipe schema. About $0.02 per 30 s reel and $0.05 per 3 min reel **[calc]**.
2. **A video-native model (Gemini) is the cheapest and simplest single call** (about $0.005–0.007 per 30 s reel with `gemini-3.5-flash-lite`) **[calc]**. It needs a second provider. That is the owner's decision, so it is listed as open, not assumed.
3. **Extract frames and audio on Cloud Run, not in the Vercel function.** ffmpeg is already in that image **[code]**; in Vercel it would be a bundled binary or a slow WASM build.
4. **Where it sits:** a new optional Workflow step after `storeDraftVideo` and before `markDraftReady`, run only when the caption gave little content. The same step serves "read this Recipe again from its video".
5. **Marking:** the draft already has `warnings`, `extractionMethod` and `estimatedFields` **[code]**. Slice 1 uses a warning plus a new method value. Ingredient quantities have no per-field mark today; that is a follow-up.
6. **The biggest risk is invented quantities.** The design allows a quantity only when the video says or shows it. Otherwise the quantity is null.
7. **Nobody has measured quality on Foodorio's reels.** Slice 1 must start with a small, owner-approved eval on about 10 reels that spends about $0.50.

## 1. Options to read the MP4

### What the AI SDK supports today

| Capability | Fact | Source |
| --- | --- | --- |
| Image, PDF, audio as message `file` parts | `type: 'file'`, `mediaType`, `data` as base64, bytes or URL. Providers: Google, Vertex, OpenAI, Anthropic. The page names OpenAI audio input only for `gpt-4o-audio-preview` (`wav`, `mp3`), and does not describe video parts. | [AI SDK prompts](https://ai-sdk.dev/docs/ai-sdk-core/prompts) **[doc]** |
| `transcribe()` | `audio` as bytes, base64 or URL. OpenAI ids on the page: `whisper-1`, `gpt-4o-transcribe`, `gpt-4o-mini-transcribe`, `gpt-4o-transcribe-diarize`, `gpt-realtime-whisper`. Result: `text`, `segments`, `language`, `durationInSeconds`. | [AI SDK transcription](https://ai-sdk.dev/docs/ai-sdk-core/transcription) **[doc]** |
| `gpt-transcribe` in the repo's SDK | The installed `@ai-sdk/openai` 4.0.134 lists `"gpt-transcribe"` in its model ids, next to `gpt-6.1-terra`. The docs page above does not list it yet. | `node_modules/@ai-sdk/openai/dist/index.d.ts` **[code]** |
| Video as a file part, Google | `mediaType: 'video/mp4'` file part. Per-part `providerOptions.google.videoMetadata`: `startOffset`, `endOffset`, `fps` (>0 to 24, default 1). `mediaResolution`: `MEDIA_RESOLUTION_LOW/MEDIUM/HIGH`. The SDK downloads any URL passed as `data`, except Files API URLs and YouTube URLs. The page documents no upload helper for the Files API. Structured output is on by default. | [AI SDK Google provider](https://ai-sdk.dev/providers/ai-sdk-providers/google-generative-ai) **[doc]** |
| Video as a file part, OpenAI | No page lists video input for any OpenAI model. The vision guide lists image types only. | [OpenAI images and vision](https://developers.openai.com/api/docs/guides/images-vision) **[doc]** |
| Structured output | Already used: `generateText` with `Output.object` in `src/extraction/llm/index.ts`. | **[code]** |

### Option (a): sampled frames, vision model

- **Input limits.** Up to 1,500 images and 512 MB per request. `detail`: `low`, `high`, `original`, `auto`. For a 720 × 1280 image the page computes 1,104 tokens at `high` and 173 at `low` (for `gpt-6-astra`; the same figure for `gpt-6.1-terra` is **[not tested]**) ([OpenAI images and vision](https://developers.openai.com/api/docs/guides/images-vision) **[doc]**).
- **Quality (expected, [not tested]).**
  - Text overlays: good when a sampled frame shows the text. Captions flash for 1–3 s, so evenly spaced frames can miss them. The page lists weak spots: non-Latin text, rotated text, small text. It advises `original` detail for small text.
  - Speech: none. A frame cannot hear.
  - Action only: the model can name visible ingredients and techniques. It cannot know amounts. The page warns that the model "may generate incorrect descriptions".
- **Latency.** One call, no upload. Prior test on this repo's model: 12 frames in 9.3 s, 3,669 input tokens ([instagram-video-file.md](instagram-video-file.md), small frames, **confirmed** there). A full read with 8–16 larger frames and a long schema output is expected at 10–25 s **[not tested]**.

### Option (b): audio, transcription, text extraction

- **Input limits.** Files up to 25 MB; formats flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm. No duration limit is stated. `gpt-transcribe` takes `languages`, `prompt` and `keywords`. `whisper-1`, `gpt-4o-transcribe`, `gpt-4o-mini-transcribe` and `gpt-4o-transcribe-diarize` are deprecated and shut down on 2027-02-26 ([OpenAI speech to text](https://developers.openai.com/api/docs/guides/speech-to-text) **[doc]**). Use `gpt-transcribe`.
- **Quality (expected, [not tested]).** Speech: the best of the three for amounts, because creators say "two cups, 200 grams". Text overlays: none. Action only: none. The page says accuracy varies by language.
- **Latency.** Not stated by OpenAI. Expected 5–15 s for 30–180 s of audio, then a text call of about 8–15 s **[not tested]**.
- **Fit.** The 25 MB limit is no problem for speech: 3 min at 48 kbps mono is about 1 MB **[calc]**. Sending the whole MP4 (10–20 MB) also fits but wastes upload time.

### Option (c): a model that takes the video directly (Gemini)

- **How to pass the file** ([Gemini video understanding](https://aistudio.google.com/docs/video-understanding), [file input methods](https://aistudio.google.com/docs/file-input-methods) **[doc]**):

  | Method | Limit |
  | --- | --- |
  | Inline | "100 MB per request"; the video page also says 20 MB total request size |
  | External public or signed HTTPS URL | 15 MB per file; no login |
  | Files API | 2 GB per file; files expire after 48 hours |
  | Cloud Storage registration | 2 GB per file; needs the Gemini API Service Agent to have Storage Object Viewer on the bucket |

  A reel is typically 10–20 MB, so it is at the edge of the 15 MB URL limit and the 20 MB inline limit. Two clean routes: upload through the Files API with a plain REST call (the AI SDK page documents no helper), or send a smaller copy (for example 480p) made on Cloud Run.
- **Sampling.** 1 frame per second by default, audio at 1 Kbps, timestamps each second. The page warns that "fast action can lose detail". `fps` up to 24 is possible. Tokens: 66 per frame at low resolution, 258 otherwise; audio 32 tokens per second; about 100 tokens per second at low resolution and about 300 at high resolution. 1M-token models take up to 3 h at low resolution. The pricing page says 25 audio tokens per second; the video page says 32. I use 32 (the higher number) **[doc]**.
- **Quality (expected, [not tested]).** It hears and sees in one call, so speech and overlays both reach the model with timestamps. At 1 fps a short overlay is seen; at low resolution small text may not be readable, so use medium or high resolution for overlays. Action-only reels: same limit as (a).
- **Latency.** Not stated by Google. Long videos advise streaming or background execution. For 30–180 s clips expect 10–40 s **[not tested]**.
- **Model ids on the AI SDK page** include `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite-preview`, `gemini-2.5-flash-lite`. The pricing page lists `gemini-3.5-flash-lite` at $0.30 in / $2.50 out per 1M tokens, and `gemini-3.8-flash` at $0.75 / $3.75 until 2026-12-31, then $1.50 / $7.50 ([Gemini pricing](https://aistudio.google.com/docs/pricing) **[doc]**, no page date shown).
- **Terms.** The free tier uses submitted content to improve Google products, with human review, and says "Do not submit sensitive, confidential, or personal information". Paid services do not use prompts for training and keep logs for abuse checks only. In the EEA, UK and Switzerland, paid-service terms apply and API clients may only be offered to users there on paid services ([Gemini API terms](https://aistudio.google.com/docs/terms) **[doc]**). Use only the paid tier.

### Option (d): mixes

- **d1 (recommended): audio transcript + 8–16 frames + caption in one `gpt-6.1-terra` call.** Speech gives amounts, frames give overlays and visible ingredients, the caption gives context. One provider. More moving parts than (c): two inputs to prepare.
- **d2: Gemini native for everything.** Same as (c). Fewer parts, second provider.
- **d3: transcript first, frames only if needed.** If the transcript already holds ingredients and steps, skip frames. Saves about 50% of the cost on talk-heavy reels. Adds a branch; keep for a later slice.

### Cost per video

Assumptions **[calc]**: a 720 × 1280 frame costs 1,104 tokens at `high` detail; frames are 8 for 30 s and 16 or 24 for 3 min as noted; the existing system prompt and schema add 1,500 input tokens; the caption adds 300; the answer is 1,500 output tokens (30 s) or 2,500 (3 min), including any thinking; a transcript is 150 tokens (30 s) or 900 (3 min). Prices from [OpenAI pricing](https://developers.openai.com/api/docs/pricing) (page shows no date; mentions 2026-07-30 and 2027-02-28 in notes) and [Gemini pricing](https://aistudio.google.com/docs/pricing): `gpt-6.1-terra` $1.00 in / $5.00 out; `gpt-transcribe` $0.0045 per minute; `gemini-3.5-flash-lite` $0.30 / $2.50; `gemini-3.8-flash` $0.75 / $3.75 until 2026-12-31, $1.50 / $7.50 from 2027-01-01. Standard tier, no batch, no caching. Cloud Run compute is not included (see section 2).

| Option | 30 s reel | 3 min reel | Note |
| --- | --- | --- | --- |
| (a) frames, `gpt-6.1-terra` | $0.018 (8 frames) | $0.040 (24 frames) | No speech |
| (b) `gpt-transcribe` + `gpt-6.1-terra` text | $0.012 | $0.029 | No overlays |
| (c) `gemini-3.5-flash-lite`, low resolution | $0.005 | $0.012 | 100 tokens per s of video |
| (c) `gemini-3.5-flash-lite`, high resolution | $0.007 | $0.023 | 300 tokens per s of video |
| (c) `gemini-3.8-flash` from 2027-01-01, low / high | $0.018 / $0.027 | $0.048 / $0.102 | Half price until 2026-12-31 |
| (d1) transcript + frames, `gpt-6.1-terra` | $0.021 (8 frames) | $0.046 (16 frames) | Recommended |

Reading the table: for a household that saves a few reels a week, every row is cents per month. The choice rests on quality and on adding a provider, not on money. A runaway (a loop, or a retry storm) is the money risk; see section 4.

## 2. Where to extract frames and audio

| | In the Vercel function | In the Cloud Run service |
| --- | --- | --- |
| ffmpeg | Needs a bundled binary. `ffmpeg-static` ships static binaries for Linux x64 and arm64, ffmpeg 6.1.1, repo licence GPL-3.0 ([ffmpeg-static](https://github.com/eugeneware/ffmpeg-static) **[doc]**). Its size was not stated on the page, and I did not measure it. It counts toward the 250 MB bundle limit. | Already in the image together with ffprobe **[code]**. No new dependency. |
| WASM | The ffmpeg.wasm FAQ: "a lot slower than native", Node support dropped after 0.12.0, 2 GB input limit ([FAQ](https://ffmpegwasm.netlify.app/docs/faq) **[doc]**). Not a good fit on the server. | Not needed. |
| Limits | Hobby: 300 s, 2 GB / 1 vCPU, 250 MB bundle ([Vercel Functions limits](https://vercel.com/docs/functions/limitations), updated 2026-08-24 **[doc]**). A step runs under that limit ([Workflow limits](https://vercel.com/docs/workflows/pricing), updated 2026-09-16 **[doc]**). | 1 vCPU, 1 GiB, request timeout 120 s, one request at a time, max 1 instance **[code]**. |
| Data movement | Download 10–20 MB from the bucket into the function, then run ffmpeg on 1 vCPU. | The service reads the MP4 from the public bucket URL (no new IAM) and returns small results. |
| Change needed | One dependency, `outputFileTracingIncludes`, tests. | A new endpoint. The README says to change the contract only together with a Foodorio ticket **[code]**. |

**Recommendation: Cloud Run.** Reasons:

1. ffmpeg and ffprobe are in the image and already tested there.
2. A native ffmpeg on 1 vCPU cuts frames in seconds; the WASM alternative is slower and has no Node support.
3. It keeps the 250 MB Vercel bundle and the GPL binary out of the app.
4. It keeps the Vercel step short: call, transcribe, call the model.

Proposed contract (the owner approves it, it is a change of the downloader's contract):

```
POST /prepare   { "key": "videos/<hex>.mp4", "frames": 8 }
200 { "ok": true, "durationSeconds": 31.2, "hasAudio": true,
      "frames": [{ "t": 3.5, "jpegBase64": "..." }, ...],
      "audio": { "mediaType": "audio/mpeg", "base64": "..." } }
```

- **Return the bytes in the response, not new bucket objects.** The bucket is public. Frames and audio of someone's video should not become more public objects that need cleanup. 8 frames at about 100–150 KB plus 1 MB of audio is a few MB **[calc]**. Keeping the existing `/download` untouched keeps the integration safe.
- **Frame choice:** a mix of scene-change frames and evenly spaced frames, scaled to 720 px on the short side, JPEG. Scene-change frames catch overlays that change. This is a design idea, **[not tested]**.
- **Audio:** mono, 16 kHz, 32–48 kbps MP3 or AAC, silence detected with ffmpeg `silencedetect` so the step can skip music-only or silent reels. Also **[not tested]**.
- **Timing:** `/download` takes 15–30 s today **[code]**. A `/prepare` that only reads, cuts and encodes is expected at a few seconds; **[not tested]**. Keep both calls apart so a Recipe that already has a Stored video can call only `/prepare`.
- **Cost:** the downloader README says household use stays inside the Cloud Run free tier **[code]**. I could not fetch the exact Cloud Run price table, so I cite no figure.
- **Open point:** one request at a time and a 429 when busy **[code]**. Two Captures at once would collide; the step must retry after a wait.

For the Gemini route (option c) a smaller 480p copy made by the same service can also solve the 15 MB URL limit.

## 3. Where it sits in the Capture pipeline, and how it is marked

### Position

The workflow today **[code]**: `loadDraftSource` → `extractSource` → optional `followCreatorLink` → `cacheDraftImage` → optional `storeDraftVideo` → `markDraftReady`.

Add one optional step, `readDraftVideo`, between `storeDraftVideo` and `markDraftReady`:

1. Run only when a Stored video exists on the draft (`draft.videoStorageKey`) and the extraction has little content: no ingredients and no steps (reuse the idea behind `hasRecipeContent` in `src/recipes/recipe-savability.ts`).
2. Call `/prepare`, then `transcribe()`, then one `generateText` with `Output.object` using the existing recipe schema, and merge the result into `extraction`.
3. Never fail the Capture: same rule as the video step (`maxRetries` 1 or 0, errors caught in the workflow, a warning on failure).
4. Keep step payloads small. Do the whole read inside one step and return only the recipe content. Workflow payloads are capped at 50 MB per step input or output, and a run is billed per event, not per byte, so one step is also cheaper ([Workflow pricing and limits](https://vercel.com/docs/workflows/pricing) **[doc]**).
5. Time budget: download 15–30 s + prepare a few seconds + transcribe + model about 30–40 s, so about 1–1.5 min extra, **[not tested]**. A step may run up to the function limit, 300 s on Hobby **[doc]**. The member waits on "Reading…" as with today's Capture; a note on #56 says the owner wants the video to arrive after the Capture later **[code]**, so make the step independent: it takes a draft id and a video key.

Where the video arrives later (the async flow in the downloader's INTEGRATION.md), the same `readDraftVideo` runs from a "re-read" start, as `rerunLinkSearch` does for the "follow" kind. A Recipe that already exists and has little content can start the same step through a "Read from video" action next to "Get video"; the result then goes to a new Capture draft for review, not straight over the Recipe. This matches how a "Capture again" works today. **[code]** for the existing patterns; the new start is a design proposal.

Never run it again for a Source whose video was already read: store `videoReadAt` on the Source, like `estimatesCheckedAt` in `src/recipes/estimate-recipes.ts` **[code]**.

### Marking the result as a guess

What exists **[code]**:

- Draft `warnings: string[]`, shown in an alert in `src/components/capture-review-app.tsx` (`data-testid="capture-warnings"`).
- Draft `extractionMethod`; the model path sets "Read with model assistance: check quantities and steps carefully." as the first warning.
- `estimatedFields`, limited to `ESTIMABLE_FIELDS`: servings, prep, cook and total time, difficulty, occasion, course, cuisine, diets. The form shows a quiet "estimated" mark and "~45 min" ([recipe-estimates.ts](../../src/recipes/recipe-estimates.ts), [recipe-content-model.ts](../../src/components/recipe-content-model.ts)). A member's change removes the mark.
- The Source snapshot `extracted` keeps what the Source stated, without estimates.

Not covered: ingredients and steps have no per-field mark. For video-derived content the whole list is a reading, not a statement.

Proposal:

| Level | Mark | Slice |
| --- | --- | --- |
| Draft | `extractionMethod` = a new value such as `video-assisted`; first warning: "Read from the video, not the caption. Check every amount and step." Say which parts were used: "heard", "seen as text", "seen only". | 1 |
| Scalar fields | Times, servings, difficulty keep the existing `estimatedFields` mark. Same rule as issue #49. | 1 (free) |
| Ingredient | Each ingredient carries `evidence`: `caption`, `spoken`, `onscreen`, `seen`. For `seen` the code sets quantity and unit to null, whatever the model said. The name stays. | 1 (in the schema; code rule) |
| Ingredient mark in review | A quiet "from video" mark on rows with `spoken` or `seen`, and an empty amount field for `seen`. Needs a new field on the ingredient. | 2 |

The `seen`-means-no-quantity rule is the main defence against invented amounts. It extends the existing "never invent quantities" rule in the system prompt **[code]**, and in code rather than in the prompt only.

## 4. Risks

| Risk | What can go wrong | Control |
| --- | --- | --- |
| Hallucinated quantities | A model "sees" an amount from a pour or a bowl. OpenAI says the model may give "approximate object counts" and "incorrect descriptions" ([images and vision](https://developers.openai.com/api/docs/guides/images-vision) **[doc]**). | Evidence field plus code rule above. Quantity only from speech, overlay text or caption. Review banner. Test on real reels first. |
| Music-only or silent reels | A transcriber may print invented text from music. **[not tested]**, and I found no primary source. | `silencedetect` and `hasAudio` (the downloader returns `hasAudio`) **[code]**. Skip transcription when there is no speech. Reject a transcript that is very short or repeated. With only frames, give the name and visible ingredients and no amounts. |
| Not English or German | `gpt-transcribe` accepts `languages`; the page says accuracy varies by language. The existing prompt copies text in the source language and writes warnings in English **[code]**. | Pass `languages: ["de","en"]` as a hint, not a limit **[not tested]** for effect. Show the detected `language` in the review. |
| Cost runaway | A retry loop, a "Capture again" spam, or a 6 min reel (the downloader limit) at 24 frames. | Read a video once per Source. Limit the read to 3 min and 16 frames. A per-household daily cap, a counter in the DB. `maxRetries` 0 or 1 on the step. A provider budget limit in the OpenAI console. A 6 min reel costs about $0.09 in (d1) **[calc, extrapolated]**; 100 of them $9. |
| Gemini data terms | The unpaid tier trains on the data and has human review ([terms](https://aistudio.google.com/docs/terms) **[doc]**). | Paid tier only. Never use a free key. |
| Gemini price change | `gemini-3.8-flash` doubles on 2027-01-01 **[doc]**. | Pin the model id in an env var, as `OPENAI_EXTRACTION_MODEL` is. |
| OpenAI model retirement | `whisper-1` and the `gpt-4o-*transcribe` models shut down on 2027-02-26 **[doc]**. | Use `gpt-transcribe` only. |
| Instagram terms | A video file is copied and now sent to model providers. The earlier research says the terms are the open, non-technical risk ([instagram-video-file.md](instagram-video-file.md)). | The owner decides; keep reading private to the Household. Not legal advice. |
| Third-party content | A creator's speech and face go to OpenAI or Google. | Send only audio and a few frames; never store them; delete nothing is left to clean if they are returned in the response. Say it in the README. |
| Downloader limits | One request at a time, 120 s timeout, 429 when busy **[code]**. | Retry once after a wait, then continue without the video read and warn. |
| Instagram reel is "Watch on Instagram" only | Licensed-music reels have no embed `video_url` and have no Stored video unless the downloader fetched one **[code]**. Their audio is music: speech may be absent. | The read skips when there is no Stored video. |

## 5. Recommendation

### Design

1. Add `POST /prepare` to the downloader: takes a bucket key, returns N JPEG frames, a small audio file and `hasAudio` in the response. No new bucket objects.
2. Add the Workflow step `readDraftVideo` after `storeDraftVideo`. It runs only for drafts with a Stored video and little content, once per Source.
3. In the step: `transcribe()` with `gpt-transcribe`, then one `generateText` with `Output.object` and the existing recipe schema plus an `evidence` field per ingredient, using `gpt-6.1-terra` (the repo's present model, `EXTRACTION_MODEL_ID`).
4. Mark the draft: new method value, a warning, the existing estimates, and null amounts for anything only seen.
5. A "Read from video" action next to "Get video" for existing Recipes with little content; it creates a review draft.

### Small first slice (about 1–2 days for one builder; the eval is half a day)

1. **Eval, no code in the app (owner approves about $0.50).** A throwaway script runs options (a), (b), (d1) and optionally (c) on about 10 reels: 3 with spoken recipes, 3 with overlay text, 2 action-only, 2 music-only. Compare against the real recipe. Write the numbers into this file. Frames and audio can be cut with the downloader's own image locally in Docker (the downloader repo is Docker-only by design).
2. `/prepare` endpoint in the downloader, with a unit test and a deploy (separate repo, owner's deploy).
3. The step plus the review warning, behind an env flag, for spoken and overlay reels only. No per-ingredient mark yet.
4. A budget guard: once per Source, 3 min and 16 frames at most.

Not in slice 1: option (c), scene-change sampling (use even sampling first), the per-ingredient review mark, a background re-read of all old Recipes.

### Decisions the owner must make

1. **Add a Google model provider (Gemini) next to OpenAI?** Pros: one call, hears and sees, cheapest per video. Cons: a second key, a second set of terms (paid tier only, EEA rules), the 2027-01-01 price rise for `gemini-3.8-flash`, the 15 MB URL limit. The recommendation above works without it. The stated stack is AI SDK + OpenAI, so I assumed OpenAI only. If yes, run it as option (c) in the same eval.
2. **Approve the downloader contract change** (`POST /prepare`) and the deploy, since the README says contract changes go with a Foodorio ticket.
3. **Approve the eval spend** (about $0.50) and name the reels, or supply 10 of your own.
4. **How much "guess" is allowed for amounts?** Option A (recommended): amounts only when said or shown as text, else empty. Option B: a good-sense estimate, marked "~" (like times today). This is a stricter rule than #49, which allows estimates for servings and times only.
5. **Automatic or on demand?** Automatic at Capture (adds about 1–1.5 min) or a "Read from video" button only. The recommendation is automatic for drafts with no ingredients and no steps, on demand otherwise.
6. **Send creators' audio and frames to a model provider at all?** Terms and privacy are the owner's call; this is not legal advice.
7. **Cost cap:** a per-day or per-month limit per Household, and the reel length cap (3 min suggested; the downloader allows 6).

## Sources

- [AI SDK: prompts, file parts](https://ai-sdk.dev/docs/ai-sdk-core/prompts), [transcription](https://ai-sdk.dev/docs/ai-sdk-core/transcription), [Google provider](https://ai-sdk.dev/providers/ai-sdk-providers/google-generative-ai)
- [OpenAI pricing](https://developers.openai.com/api/docs/pricing), [speech to text](https://developers.openai.com/api/docs/guides/speech-to-text), [images and vision](https://developers.openai.com/api/docs/guides/images-vision)
- [Gemini video understanding](https://aistudio.google.com/docs/video-understanding), [file input methods](https://aistudio.google.com/docs/file-input-methods), [pricing](https://aistudio.google.com/docs/pricing), [API terms](https://aistudio.google.com/docs/terms) (the `ai.google.dev/gemini-api/docs/...` addresses redirect here)
- [Vercel Functions limits](https://vercel.com/docs/functions/limitations), [Workflow pricing and limits](https://vercel.com/docs/workflows/pricing)
- [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static), [ffmpeg.wasm FAQ](https://ffmpegwasm.netlify.app/docs/faq)
- Repo: `src/extraction/llm/index.ts`, `src/workflows/capture-extraction.ts`, `src/workflows/capture-extraction-steps.ts`, `src/sources/source-video.ts`, `src/capture/capture-drafts.ts`, `src/recipes/recipe-estimates.ts`, `src/recipes/estimate-recipes.ts`, `src/components/recipe-content-model.ts`, `src/components/capture-review-app.tsx`
- Downloader repo `danielgriese/foodorio-video-downloader`: `README.md`, `docs/INTEGRATION.md`
