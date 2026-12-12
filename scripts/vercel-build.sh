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

npx payload run src/ingredients/sync-catalog.cli.ts
npx payload run src/ingredients/backfill-recipe-ingredients.cli.ts
# Estimates for stored Recipes: idempotent (skips Recipes already checked
# or with nothing missing), at most 20 small model calls per deploy, and
# non-fatal: a failure leaves the rest for the next deploy.
RECIPES_ESTIMATE_LIMIT=20 npx payload run src/recipes/estimate-recipes.cli.ts \
  || echo "Recipe estimates skipped: the next deploy retries them"
npx next build
