# Deploy the private release (Vercel + Neon + Blob)

Audience: the owner. Goal: a private Foodorio for the two trial members.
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
3. Vercel sets `BLOB_READ_WRITE_TOKEN` on the project. Do not copy it into git.
4. Without this variable the app writes Media to local disk. That is not durable on Vercel.

The store is public-read. File names are not random, so treat uploaded photos as unlisted, not secret. Members see them through `/api/media/file/<name>`.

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
| `TRIAL_MEMBER_ALEX_ACCESS_KEY` | you | Long random string. A credential. |
| `TRIAL_MEMBER_SAM_ACCESS_KEY` | you | A different long random string. A credential. |
| `OPENAI_API_KEY` | OpenAI | Model extraction and photo reading. |
| `OPENAI_EXTRACTION_MODEL` | optional | Overrides the default model id. |
| `BLOB_READ_WRITE_TOKEN` | Blob store | Set by Vercel in step 3. |

Generate a random value: `openssl rand -base64 48`.

## 6. Run migrations (once, before the first real use)

Warning: the app does not migrate on start. Production does not use Payload `push`.

1. `vercel env pull .env.vercel.production --environment=production`
2. `set -a; source .env.vercel.production; set +a`
3. `DATABASE_URL="$DATABASE_URL_UNPOOLED" NODE_ENV=production npm run migrate`
4. `DATABASE_URL="$DATABASE_URL_UNPOOLED" NODE_ENV=production npm run migrate:status`
5. Keep the same shell for section 7. Delete `.env.vercel.production` at the end (it holds secrets).

The Blob plugin adds no database column in this setup, so no extra migration is needed for it.

## 7. Deploy, then seed

1. Deploy: push to the production branch, or run `vercel --prod`.
2. Open `https://<your-domain>/admin` and create the first operator user.
3. Run these from the shell of section 6, with `DATABASE_URL` set to the **unpooled** URL (they are one-off scripts):
   1. `DATABASE_URL="$DATABASE_URL_UNPOOLED" npm run provision:trial` prints one access URL for Alex and one for Sam. Send each only to its owner.
   2. `DATABASE_URL="$DATABASE_URL_UNPOOLED" npm run ingredients:sync` loads the Ingredient catalog.
   3. `DATABASE_URL="$DATABASE_URL_UNPOOLED" npm run ingredients:backfill` maps existing Recipe lines to Ingredients. Run it after sync. It is safe to rerun.
4. Open each member URL. Check the name in the top-right corner. Bookmark the product, not `/admin`.

Later runbook: `docs/specs/2026-08-13-home-poc-trial-handoff.md`.

## 8. Limits to know

- **Function duration.** Extraction runs inside Vercel Functions (steps and the fetch/model call). Each invocation is bounded by the project's max function duration. Current defaults and maximums depend on plan and Fluid Compute: check https://vercel.com/docs/functions/limitations **(unverified)**. Model extraction retries up to 2 times per step. If a step times out, raise `maxDuration` on the Workflow routes or retry the Capture.
- **Photo upload size.** Photos upload through a Next route as multipart. Vercel Functions reject request bodies over about 4.5 MB (HTTP 413) **(unverified for this project)**. The app allows 25 MB per photo and 8 photos, so large originals can fail on Vercel. Until the client downsizes photos, advise members to use photos under about 4 MB in total per upload, or upload one photo at a time. This is a known gap, not solved by the Blob plugin (Blob client uploads are not enabled).
- **Blob.** Hobby and Pro include a storage and transfer allowance. Check https://vercel.com/docs/vercel-blob/usage-and-pricing **(unverified)**.
- **Neon Free.** Compute sleeps after 5 minutes idle. The first request after idle is slower.

## 9. Verify

1. Sign in as Alex. Capture a recipe from a link. Wait for the draft to become ready.
2. Capture a recipe from one small photo. Confirm the image shows in the draft.
3. In the Vercel dashboard, Storage, Blob, confirm the photo and its `card`/`hero` sizes exist.
4. If a Capture stays "extracting", check Workflow runs and the function logs. The most common cause is the system-environment-variable checkbox in section 4.
