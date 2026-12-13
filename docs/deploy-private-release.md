# Deploy the private release (Vercel + Neon + Blob)

Audience: the owner. Goal: a private Foodorio for your own Household and its members.
Items marked **(unverified)** were not tested against a real Vercel project.

## 1. Prerequisites

- A Vercel account with the repo imported as a project (Next.js preset).
- Node 20+ locally, the Vercel CLI (`npm i -g vercel`), and `vercel link` run once in this checkout.
- An OpenAI API key.

## 2. Create the database (Neon, Frankfurt)

1. Open the Neon integration on the Vercel Marketplace. Add it to the Foodorio project.
2. Create a Free-plan database in AWS Europe (Frankfurt).
3. Open Project, Settings, Environment Variables. Confirm Neon injected:
   - `DATABASE_URL` (pooled host, used at runtime).
   - `DATABASE_URL_UNPOOLED` (direct host, used for migrations).
4. `vercel.json` already pins Functions to `fra1`. Confirm it under Settings, Functions.

Background: `docs/research/cloud-database-for-private-vercel-trial.md`.
`scripts/setup-neon-vercel.sh` walks the same steps interactively.

## 3. Create the Blob store (Media)

1. Open the project, Storage tab, Create Database, Blob.
2. Choose a public store in the same region (Frankfurt). Connect it to the Foodorio project for Production (and Preview if wanted).
3. Vercel sets `BLOB_STORE_ID` and `BLOB_WEBHOOK_PUBLIC_KEY` on the project. The app authenticates with Vercel OIDC: `@vercel/blob` (2.5 or later) pairs `BLOB_STORE_ID` with the short-lived OIDC token that Vercel gives each function. No long-lived Blob secret exists. See https://vercel.com/docs/vercel-blob#oidc-access-by-default.
4. Keep "Secure backend access with OIDC federation" on in the project settings (it is on by default).
5. Without `BLOB_STORE_ID` (and without `BLOB_READ_WRITE_TOKEN`) the app writes Media to local disk. That is not durable on Vercel.

The store connection decides which environments may use OIDC. The current connection covers Production and Preview. `vercel env pull` gives a **Development** OIDC token, so a local script against the real store fails with "OIDC is enabled for this project, but not for the "development" environment". To test against the real store from a laptop, add Development to the store connection (store, Projects tab), then run `vercel env pull` and export `BLOB_STORE_ID` and `VERCEL_OIDC_TOKEN`.

A classic read-write token still works as a fallback: when you connect the store, select "Add a read-write token env var to this connection" to get `BLOB_READ_WRITE_TOKEN`. When both are set, `BLOB_STORE_ID` (OIDC) wins, like in `@vercel/blob`. Do not copy any token into git.

`src/media/vercel-blob-adapter.ts` is a small Payload storage adapter on `@payloadcms/plugin-cloud-storage`. It replaces `@payloadcms/storage-vercel-blob`, because that plugin (3.86.0 up to 3.96.0 and the 4.0 canaries) only accepts a `vercel_blob_rw_...` token.

The store is public-read. File names are not random, so treat uploaded photos as unlisted, not secret. Members see them through `/api/media/file/<name>`.

## 3b. Set up the Google Cloud Storage bucket (Stored videos and Media)

One public Google Cloud Storage bucket holds the Stored videos (`videos/<random>.mp4`) and the Media files (`media/<filename>`). With the four `GCS_*` variables, new videos and new Media go to the bucket. Without them, both go to the Blob store from step 3. The owner did these steps in the Google Cloud console for the bucket `foodorio`, and `npm run storage:check` passed against it. The `gcloud` commands are the same steps for a terminal; they were **not run (unverified)**.

Costs (https://cloud.google.com/storage/pricing, read in December 2026): Standard storage in `us-central1` is about $0.020 per GB each month, data transfer to the internet is $0.12 per GB, writes are $0.005 and reads $0.0004 per 1,000. European region prices are behind a selector on that page **(unverified)**. A 720p reel is about 15 MB per minute, so 100 reels of 90 s are about 2.3 GB.

1. Create the bucket with uniform bucket-level access and without public access prevention. Console: Cloud Storage, Buckets, Create. Bucket names are global.

   ```bash
   gcloud storage buckets create gs://<bucket> --project=<project> \
     --location=europe-west3 --uniform-bucket-level-access --no-public-access-prevention
   ```

2. Make objects publicly readable, without listing. Console: bucket, Permissions, Grant access, principal `allUsers`, role "Storage Legacy Object Reader", Save, Allow public access. That role has only `storage.objects.get`. Do not give `allUsers` "Storage Object Viewer": it includes `storage.objects.list`, so anyone could list every file (https://cloud.google.com/storage/docs/access-control/making-data-public). Anyone with a link can read a file. Video names are 128-bit random; Media names are not random, so treat photos as unlisted, not secret.

   ```bash
   gcloud storage buckets add-iam-policy-binding gs://<bucket> \
     --member=allUsers --role=roles/storage.legacyObjectReader
   ```

3. Allow the app to read frames (CORS). Console: bucket, Configuration, Cross-origin resource sharing, Edit. Origins `https://foodorio.vercel.app` and `http://localhost:3100`; methods `GET`, `HEAD`; response headers `Content-Type`, `Content-Length`, `Content-Range`, `Accept-Ranges`, `ETag`, `Range`; max age 3600. Add your own domain if you use one. Without this rule the videos still play, but "Use this frame as Recipe image" is hidden.

   ```json
   [
     {
       "origin": ["https://foodorio.vercel.app", "http://localhost:3100"],
       "method": ["GET", "HEAD"],
       "responseHeader": ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "ETag", "Range"],
       "maxAgeSeconds": 3600
     }
   ]
   ```

   ```bash
   gcloud storage buckets update gs://<bucket> --cors-file=cors.json
   ```

4. Create a service account for this bucket only. Console: IAM & Admin, Service Accounts, Create service account (`foodorio-storage`), give it **no** project role. Then bucket, Permissions, Grant access, the service account email, role "Storage Object User" (create, read, delete objects in this bucket).

   ```bash
   gcloud iam service-accounts create foodorio-storage --project=<project>
   gcloud storage buckets add-iam-policy-binding gs://<bucket> \
     --member=serviceAccount:foodorio-storage@<project>.iam.gserviceaccount.com \
     --role=roles/storage.objectUser
   ```

5. Create a JSON key. Console: the service account, Keys, Add key, Create new key, JSON. An organization policy may block key creation (`iam.disableServiceAccountKeyCreation`); a personal project usually allows it. The file is a credential.

6. Run the script from the repository root. It reads the key file, writes the four `GCS_*` values to `.env`, sets them on Vercel for production, and never prints the key. Then delete the key file or move it into a password manager.

   ```bash
   ./scripts/set-gcs-env.sh ~/Downloads/<key-file>.json <bucket>
   ```

7. Check the bucket. The script uploads a test object, reads it through the public URL, checks Range and CORS, confirms that the public cannot list the bucket, and deletes the object. It prints only PASS and FAIL lines.

   ```bash
   npm run storage:check
   ```

8. Local development: with the `GCS_*` values in `.env`, `npm run dev` stores new Media and videos in the same bucket as production. To keep local files on disk, remove the four `GCS_*` lines from `.env` and pass another env file to the check (`npm run storage:check -- <file>`). The integration tests never use the bucket (`vitest.config.ts` blanks `GCS_BUCKET`).

9. Optional cost settings. Foodorio deletes a video when its Recipe or Source is deleted, so add no age-based lifecycle rule (it would remove files still in use). Cloud Storage keeps deleted objects for 7 days by default (soft delete, billed): bucket, Protection, Soft delete policy, or `gcloud storage buckets update gs://<bucket> --clear-soft-delete`. Add a budget alert under Billing, Budgets & alerts (for example 1 EUR each month for this project).

### Copy existing Media from Blob to the bucket (one time)

Media documents do not change: their URLs are `/api/media/file/<name>` in every store. Only the files move. Until a file is in the bucket, the app reads it from Blob, so images work before, during and after the copy. The copy never deletes a Blob file, and a second run copies only what is missing.

The copy runs inside a Vercel build, because only the build has the production database and store values (`vercel env pull` returns placeholders for the secret ones).

1. Deploy the version with the `GCS_*` variables set. New Media now goes to the bucket.
2. Dry run: set the flag, redeploy, and read the "Media copy to Google Cloud Storage" lines in the build log. Nothing is written.

   ```bash
   printf 'dry-run' | npx vercel env add MEDIA_MIGRATE_TO_GCS production
   npx vercel deploy --prod
   ```

3. Copy: change the flag, redeploy, and expect `RESULT: PASS` in the build log.

   ```bash
   printf 'copy' | npx vercel env update MEDIA_MIGRATE_TO_GCS production --yes
   npx vercel deploy --prod
   ```

4. Remove the flag. Leaving it is harmless (each build then only checks that every file is in the bucket).

   ```bash
   npx vercel env rm MEDIA_MIGRATE_TO_GCS production
   ```

5. Keep the Blob store connected until you are sure. To end the fallback later, disconnect the store from the project; that is the owner's decision and the app does not need it.

Locally the same script copies from `media/` on disk (or from Blob when `BLOB_STORE_ID` is set) with the `GCS_*` values of `.env`: `npm run media:migrate-to-gcs -- --dry-run`, then `npm run media:migrate-to-gcs`. The Vercel build route was **not run (unverified)**; the copy logic is covered by integration tests with fakes.

`src/media/gcs-media-adapter.ts` is a small own adapter instead of `@payloadcms/storage-gcs@3.86.0`: that plugin cannot fall back to Blob for a file that is not copied yet, and it depends on `@google-cloud/storage` 7 while the video storage uses 9.

## 4. Enable Workflow on Vercel

Capture extraction runs as a Workflow SDK run (`src/workflows/capture-extraction.ts`).

1. Open Settings, Environment Variables. Tick **Enable access to System Environment Variables**. Redeploy afterwards.
   - Without it, `VERCEL_DEPLOYMENT_ID` is missing. Workflow then selects the local filesystem World and every run fails (read-only filesystem, `EROFS`). Setting `WORKFLOW_TARGET_WORLD=vercel` does not fix it.
2. No other setup. The Vercel World (storage, queue, OIDC auth) is selected automatically on deploy. `withWorkflow` in `next.config.ts` emits the handlers.
3. Workflow needs a Vercel plan that includes it. Check the current limits and pricing at https://vercel.com/docs/workflows **(unverified for the owner's plan)**.
4. To inspect runs: Vercel dashboard, project, Workflows (**unverified** for the exact menu name), or `npx workflow inspect runs` against the deployment.

## 5. Environment variables (names only)

Set these under Settings, Environment Variables for Production. Mark secrets Sensitive.

| Name | Source | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Neon integration | Pooled URL. Runtime. |
| `DATABASE_URL_UNPOOLED` | Neon integration | Direct URL. Migrations only. |
| `PAYLOAD_SECRET` | you | Long random string. Never change it later without a plan. |
| `APP_ORIGIN` | you | Public origin, for example `https://<your-domain>`. No trailing slash. |
| `NEXT_PUBLIC_APP_URL` | you | Same value as `APP_ORIGIN`. Public by design. |
| `HOUSEHOLD_MEMBERS` | you | Member display names, comma-separated, 1 to 6, for example `Daniel,Anna`. |
| `HOUSEHOLD_ACCESS_SECRET` | you | Long random string. Derives every member's access key. A credential. |
| `TRIAL_MEMBER_ALEX_ACCESS_KEY` | optional | Only used when `HOUSEHOLD_MEMBERS` is unset: the build then provisions the trial Household. |
| `TRIAL_MEMBER_SAM_ACCESS_KEY` | optional | Same as above. |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Google AI Studio (paid tier) | Every model call: captions, pages, photos, Estimates, Read from video. A credential: mark it Sensitive. |
| `GEMINI_TEXT_MODEL`, `GEMINI_VISION_MODEL`, `GEMINI_ESTIMATES_MODEL`, `GEMINI_VIDEO_MODEL` | optional | Override the model id per kind of call (`src/extraction/models.ts`). |
| `BLOB_STORE_ID` | Blob store | Set by Vercel in step 3. Not a secret. Used with the Vercel OIDC token. |
| `BLOB_WEBHOOK_PUBLIC_KEY` | Blob store | Set by Vercel in step 3. Not used by the app. |
| `BLOB_READ_WRITE_TOKEN` | optional | Classic static token. Only needed where OIDC is not available. |
| `GCS_BUCKET` | step 3b | Bucket name. Without the `GCS_*` values, Stored videos and Media go to Blob. |
| `GCS_PROJECT_ID` | step 3b | Google Cloud project id. |
| `GCS_CLIENT_EMAIL` | step 3b | Service account email. |
| `GCS_PRIVATE_KEY` | step 3b | Service account private key. A credential: mark it Sensitive. |
| `VIDEO_DOWNLOADER_URL` | optional | `https://foodorio-video-downloader-x74ph32sda-ey.a.run.app`. The video download service for reels whose embed has no video file. Needs the `GCS_*` values; `GCS_CLIENT_EMAIL` has `roles/run.invoker` on the service. Not a secret. |
| `MEDIA_MIGRATE_TO_GCS` | optional | `dry-run` or `copy`: the build copies Media files from Blob to the bucket (step 3b). |

Generate a random value: `openssl rand -base64 48`.

`./scripts/set-vercel-env.sh "Daniel,Anna"` sets `PAYLOAD_SECRET`, `HOUSEHOLD_MEMBERS`, `HOUSEHOLD_ACCESS_SECRET`, `APP_ORIGIN`, `NEXT_PUBLIC_APP_URL`, and `GOOGLE_GENERATIVE_AI_API_KEY` for you. It generates the secrets once, keeps them on re-runs, stores them in `.env.vercel.production.secrets` (gitignored), and never prints a value. Without names it asks for them. It updates a variable that exists and adds one that does not. It does not touch existing `TRIAL_*` variables.

## 6. Run migrations (before the first real use, and after every deploy that adds one)

Warning: the app does not migrate on start. Production does not use Payload `push`.

1. `vercel env pull .env.vercel.production --environment=production`
2. `set -a; source .env.vercel.production; set +a`
3. `DATABASE_URL="$DATABASE_URL_UNPOOLED" NODE_ENV=production npm run migrate`
4. `DATABASE_URL="$DATABASE_URL_UNPOOLED" NODE_ENV=production npm run migrate:status`
5. Keep the same shell for section 7. Delete `.env.vercel.production` at the end (it holds secrets).

The Blob storage adapter adds no database column in this setup, so no extra migration is needed for it.

The chain is `20260908_162748_baseline_postgres` → `20261212_093201_structured_recipes_capture` → `20261212_104146_private_release` (Ingredient catalog and Recipe ingredient mapping, Source kinds, Capture draft inputs including the bookmarklet's supplied image) → `20261212_194156_member_access_key_source` (records whether an access key comes from the environment or from the app) → … → `20261213_100609_share_tokens` (share-token hashes for the iPhone Shortcut) → `20261213_102017_stored_video` (Stored video fields on Sources and Capture drafts). It was verified against a fresh empty database with `NODE_ENV=production npm run migrate`.

## 7. Deploy, get the first links, then manage members in the app

The build (`scripts/vercel-build.sh`) migrates, provisions, syncs the Ingredient catalog, backfills Recipe ingredients, and builds. When `HOUSEHOLD_MEMBERS` is set, it runs `provision:household`. Otherwise, when both `TRIAL_*` keys are set, it runs `provision:trial`. Provisioning is non-fatal and its output (the links) goes to `/dev/null`.

1. Deploy: push to the production branch, or run `vercel --prod`.
2. Open `https://<your-domain>/admin` and create the first operator user. Provisioning waits for this user.
3. Redeploy once, so the build provisions the Household.
4. Run `npm run access:links` locally. It reads `.env.vercel.production.secrets` and prints `Name: https://<your-domain>/enter/<key>` for each bootstrap member (the names in `HOUSEHOLD_MEMBERS`). Send each link only to its member.
5. Open each link. Check the name in the top-right corner. Bookmark the product, not `/admin`.

### Change the members: no redeploy

Open the **Household** screen as any member.

- **Add member**: enter the name. The app shows the access link once. Copy or share it, and send it only to that member. The member opens it once on each device.
- **New access link** (the member's "…" menu): use it when a link is lost or was seen by someone else. The old link and that member's sessions stop working. If you renew your own link, the device in use stays signed in.
- **Remove from Household** (the member's "…" menu): ends the membership at once and revokes the link and sessions. Recipes and Cookings stay with the Household. You cannot remove yourself, so one member always stays.

Foodorio does not show an existing link again. A Household has at most 6 members.

### Share from iPhone: no setup on Vercel

Each member creates their own share token on the **Household** screen (**Share from iPhone**) and builds the Shortcut with the steps at `/household/share-setup`. The Shortcut posts to `https://<your-domain>/api/captures/share`. No environment variable is needed. The rate limit (30 requests per token per minute) is in memory per function instance, so the real ceiling on Vercel is a small multiple of 30.

### What the build still does

`HOUSEHOLD_MEMBERS` is now only a bootstrap list. On each deploy, `provision:household`:

- creates the Household and each listed member that never existed;
- never ends a membership: a name that leaves the list changes nothing;
- never adds a removed member again: add that member in the app;
- on a changed `HOUSEHOLD_ACCESS_SECRET`, rotates only the links still derived from the secret, and signs those members out. A link created or renewed in the app stays valid. To rotate, delete the line from `.env.vercel.production.secrets`, re-run `./scripts/set-vercel-env.sh`, redeploy, and send the new bootstrap links.

`npm run access:links` prints only the bootstrap links. A printed link no longer works after that member got a new link, or was removed, in the app.

If every member loses access, add a new name to `HOUSEHOLD_MEMBERS` (`./scripts/set-vercel-env.sh "Daniel,Anna,Rescue"`), redeploy, print the links, sign in with the new one, and repair the members in the app.

A trial Household from an earlier deploy (Alex, Sam) stays in the database, and its links keep working. To close it, open `/admin`, Household memberships, and set "Ended At" on both trial members.

To provision without a deploy, run from the shell of section 6: `DATABASE_URL="$DATABASE_URL_UNPOOLED" npm run provision:household`. The same works for `ingredients:sync` and `ingredients:backfill`.

Later runbook: `docs/specs/2026-08-13-home-poc-trial-handoff.md`.

## 8. Limits to know

- **Function duration.** Extraction runs inside Vercel Functions (steps and the fetch/model call). Each invocation is bounded by the project's max function duration. Current defaults and maximums depend on plan and Fluid Compute: check https://vercel.com/docs/functions/limitations **(unverified)**. Model extraction retries up to 2 times per step. If a step times out, raise `maxDuration` on the Workflow routes or retry the Capture.
- **Photo upload size.** Photos upload through a Next route as one multipart request. Vercel Functions reject request bodies over 4.5 MB (HTTP 413). The browser therefore re-encodes photos as JPEG (2000 px, then 1600 px, then 1280 px) until the whole upload fits 4 MB, and refuses with "Send fewer pages" if it still does not. A text page is about 0.3 to 0.8 MB at 2000 px, so 4 to 8 pages fit. A photo the browser cannot decode (for example HEIC in Chrome) is sent as is and may exceed the limit: take photos as JPEG or use Safari on the iPhone.
- **Bookmarklet size.** Each of the two requests stays under 4.0 MB in encoded bytes (`src/capture/page-capture-budget.ts`). The bookmarklet posts `multipart/form-data` to `/captures/from-page` (raw UTF-8, no percent-encoding), then the confirm page sends the same data as JSON to `/api/graphql`. The bookmarklet measures real bytes with `Blob`. The image data URL fits 1.6 MB (it steps down from 1600 px to 480 px and from JPEG quality 0.85 to 0.4, and is dropped if nothing fits). The HTML fits 2.0 MB as JSON-encoded UTF-8 (head with JSON-LD and Open Graph tags first, then body text; JSON-LD scripts are kept whole and moved into the head if the body is cut). Measured locally in Chromium with a 3.8 M character (4.5 MB) German page and a 27 MB image: form POST 3.32 MB, GraphQL request 3.37 MB, draft ready with the JSON-LD Recipe. The 4.0 MB budget and Vercel's 4.5 MB rejection were **not tested on a deployed Vercel project (unverified)**.
- **Stored videos.** The video step fetches Instagram's CDN from Vercel's `fra1` IPs. Whether Instagram serves the embed page and the file there is **unverified**; if it refuses, Captures still work and play the embed. Videos larger than 80 MB or slower than 90 s are skipped. With `VIDEO_DOWNLOADER_URL`, reels without a video link go to the video download service (130 s client timeout); the Workflow route has `maxDuration: 'max'` and the GraphQL route ("Get video") sets `maxDuration = 300`.
- **Blob.** Hobby includes 1 GB of storage, 10 GB of transfer, 10,000 simple and 2,000 advanced operations each month (https://vercel.com/docs/vercel-blob/usage-and-pricing, read in December 2026). Above a limit, Vercel blocks Blob for 30 days. With the `GCS_*` variables, new Media and videos do not use Blob.
- **Neon Free.** Compute sleeps after 5 minutes idle. The first request after idle is slower.

## 9. Verify

1. Sign in as a member. Capture a recipe from a link. Wait for the draft to become ready.
2. Capture a recipe from one photo. Confirm the page photo shows in the draft's "Photographed pages" panel. (The Recipe starts without an image unless you tap the photo.)
3. Confirm the photo and its `card`/`hero` sizes exist: under `media/` in the bucket (Google Cloud console) with the `GCS_*` variables, otherwise in the Vercel dashboard, Storage, Blob.
4. Share from iPhone: create a share token on the Household screen, then run `curl -s -X POST https://<your-domain>/api/captures/share -H "Authorization: Bearer <token>" -H "Content-Type: application/json" -d '{"text":"https://www.instagram.com/p/<post>/"}'`. Expect `"ok":true` and a new Capture draft. Remove the token afterwards if it was only a test.
5. If a Capture stays "extracting", check Workflow runs and the function logs. The most common cause is the system-environment-variable checkbox in section 4.
