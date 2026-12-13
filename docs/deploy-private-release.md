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

## 3b. Create the video bucket (Stored videos, Google Cloud Storage)

Foodorio keeps the video file of public Instagram posts as Stored videos (see README). In production they go to a public Google Cloud Storage bucket. Without the `GCS_*` variables they go to the Blob store from step 3. **(unverified: no real bucket was used; the adapter is tested only against the library interface.)**

Costs: a 720p reel is about 15 MB per minute, so 100 reels of 90 s are about 2.3 GB. Check the current Cloud Storage price for `europe-west3`.

Run these with the `gcloud` CLI, logged in as the owner. Replace `foodorio-videos` (bucket names are global, so pick your own) and `<project>`.

1. Create the bucket in Frankfurt, with uniform bucket-level access and public access allowed:

   ```bash
   gcloud storage buckets create gs://foodorio-videos --project=<project> \
     --location=europe-west3 --uniform-bucket-level-access --no-public-access-prevention
   ```

2. Make objects publicly readable (no per-object ACLs; object names are 128-bit random, so the URLs are unlisted, not secret):

   ```bash
   gcloud storage buckets add-iam-policy-binding gs://foodorio-videos \
     --member=allUsers --role=roles/storage.objectViewer
   ```

3. Allow the app to read frames (CORS). Save this as `cors.json` (outside the repo is fine):

   ```json
   [
     {
       "origin": ["https://foodorio.vercel.app", "http://localhost:3100"],
       "method": ["GET", "HEAD"],
       "responseHeader": ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "Range"],
       "maxAgeSeconds": 3600
     }
   ]
   ```

   Then run `gcloud storage buckets update gs://foodorio-videos --cors-file=cors.json`. Add your own domain to `origin` if you use one. Without this rule the videos still play, but "Use this frame as Recipe image" is hidden.

4. Create a service account that may write to this bucket only:

   ```bash
   gcloud iam service-accounts create foodorio-videos --project=<project>
   gcloud storage buckets add-iam-policy-binding gs://foodorio-videos \
     --member=serviceAccount:foodorio-videos@<project>.iam.gserviceaccount.com \
     --role=roles/storage.objectAdmin
   gcloud iam service-accounts keys create foodorio-videos-key.json \
     --iam-account=foodorio-videos@<project>.iam.gserviceaccount.com
   ```

   An organization policy may block key creation (`iam.disableServiceAccountKeyCreation`); a personal project usually allows it.

5. Add the variables to Vercel (Production, and Preview if wanted). Take `client_email` and `private_key` from the key file:

   ```bash
   npx vercel env add GCS_BUCKET production        # foodorio-videos
   npx vercel env add GCS_PROJECT_ID production    # <project>
   npx vercel env add GCS_CLIENT_EMAIL production  # client_email
   jq -r .private_key foodorio-videos-key.json | npx vercel env add GCS_PRIVATE_KEY production
   ```

   Or put the four values in `.env` (the key on one line with `\n`) and run `./scripts/set-vercel-env.sh`. Mark `GCS_PRIVATE_KEY` Sensitive. Delete the key file afterwards and never commit it. Redeploy.

6. Lifecycle: Foodorio deletes a video when its Recipe or Source is deleted. Add no age-based delete rule (it would remove videos still in use). Cloud Storage keeps deleted objects for 7 days by default (soft delete, billed); `gcloud storage buckets update gs://foodorio-videos --clear-soft-delete` turns that off.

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
| `OPENAI_API_KEY` | OpenAI | Model extraction and photo reading. |
| `OPENAI_EXTRACTION_MODEL` | optional | Overrides the default model id. |
| `BLOB_STORE_ID` | Blob store | Set by Vercel in step 3. Not a secret. Used with the Vercel OIDC token. |
| `BLOB_WEBHOOK_PUBLIC_KEY` | Blob store | Set by Vercel in step 3. Not used by the app. |
| `BLOB_READ_WRITE_TOKEN` | optional | Classic static token. Only needed where OIDC is not available. |
| `GCS_BUCKET` | step 3b | Video bucket name. Without the four `GCS_*` values, Stored videos go to Blob. |
| `GCS_PROJECT_ID` | step 3b | Google Cloud project id. |
| `GCS_CLIENT_EMAIL` | step 3b | Service account email. |
| `GCS_PRIVATE_KEY` | step 3b | Service account private key. A credential: mark it Sensitive. |

Generate a random value: `openssl rand -base64 48`.

`./scripts/set-vercel-env.sh "Daniel,Anna"` sets `PAYLOAD_SECRET`, `HOUSEHOLD_MEMBERS`, `HOUSEHOLD_ACCESS_SECRET`, `APP_ORIGIN`, `NEXT_PUBLIC_APP_URL`, and `OPENAI_API_KEY` for you. It generates the secrets once, keeps them on re-runs, stores them in `.env.vercel.production.secrets` (gitignored), and never prints a value. Without names it asks for them. It updates a variable that exists and adds one that does not. It does not touch existing `TRIAL_*` variables.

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
- **Stored videos.** The video step fetches Instagram's CDN from Vercel's `fra1` IPs. Whether Instagram serves the embed page and the file there is **unverified**; if it refuses, Captures still work and play the embed. Videos larger than 80 MB or slower than 90 s are skipped.
- **Blob.** Hobby and Pro include a storage and transfer allowance. Check https://vercel.com/docs/vercel-blob/usage-and-pricing **(unverified)**.
- **Neon Free.** Compute sleeps after 5 minutes idle. The first request after idle is slower.

## 9. Verify

1. Sign in as a member. Capture a recipe from a link. Wait for the draft to become ready.
2. Capture a recipe from one photo. Confirm the page photo shows in the draft's "Photographed pages" panel. (The Recipe starts without an image unless you tap the photo.)
3. In the Vercel dashboard, Storage, Blob, confirm the photo and its `card`/`hero` sizes exist.
4. Share from iPhone: create a share token on the Household screen, then run `curl -s -X POST https://<your-domain>/api/captures/share -H "Authorization: Bearer <token>" -H "Content-Type: application/json" -d '{"text":"https://www.instagram.com/p/<post>/"}'`. Expect `"ok":true` and a new Capture draft. Remove the token afterwards if it was only a test.
5. If a Capture stays "extracting", check Workflow runs and the function logs. The most common cause is the system-environment-variable checkbox in section 4.
