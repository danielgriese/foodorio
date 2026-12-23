#!/usr/bin/env bash
#
# Vercel build (vercel.json buildCommand): migrate, provision, seed, build.
# Provisioning is non-fatal and its stdout (access URLs) goes to /dev/null.

set -euo pipefail

export DATABASE_URL="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}" NODE_ENV=production

npx payload migrate

if [[ -n "${HOUSEHOLD_MEMBERS:-}" ]]; then
  npx payload run src/provisioning/provision-home-household.cli.ts > /dev/null \
    || echo "Household provisioning skipped: create the operator at /admin, then redeploy"
elif [[ -n "${TRIAL_MEMBER_ALEX_ACCESS_KEY:-}" && -n "${TRIAL_MEMBER_SAM_ACCESS_KEY:-}" ]]; then
  npx payload run src/provisioning/provision-trial-household.cli.ts > /dev/null \
    || echo "Trial provisioning skipped: create the operator at /admin, then redeploy"
fi

# One-time copy of Media files from Vercel Blob to the bucket, switched on
# by MEDIA_MIGRATE_TO_GCS ("dry-run" or "copy"). Non-fatal: images that are
# not copied yet are still read from Blob.
case "${MEDIA_MIGRATE_TO_GCS:-}" in
  dry-run) npx payload run src/media/migrate-media-to-gcs.cli.ts -- --dry-run || echo "Media copy dry run failed" ;;
  copy) npx payload run src/media/migrate-media-to-gcs.cli.ts || echo "Media copy is incomplete: redeploy to run it again" ;;
esac

npx payload run src/ingredients/sync-catalog.cli.ts
npx payload run src/ingredients/backfill-recipe-ingredients.cli.ts
npx payload run src/wines/sync-grapes.cli.ts
npx next build
