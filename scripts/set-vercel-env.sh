#!/usr/bin/env bash
#
# Sets Foodorio's production environment variables on the linked Vercel
# project. Run it yourself from the repository root: it handles secrets.
#
#   ./scripts/set-vercel-env.sh "Daniel,Anna"   # your own Household members
#   ./scripts/set-vercel-env.sh                 # asks for the names
#
# - Generates PAYLOAD_SECRET and HOUSEHOLD_ACCESS_SECRET (kept on re-runs).
# - Stores HOUSEHOLD_MEMBERS (1 to 6 comma-separated display names): the
#   bootstrap members. Later members are added on the Household screen.
# - Without member names, falls back to the two trial access keys.
# - Copies GOOGLE_GENERATIVE_AI_API_KEY from .env, and the four GCS_* values for Stored
#   videos when GCS_BUCKET is set in .env (docs/deploy-private-release.md, 3b).
# - Never prints a secret value.
#
# The values are also stored in .env.vercel.production.secrets (gitignored).
# Print the bootstrap member links with: npm run access:links

set -euo pipefail

APP_URL="${APP_URL:-https://foodorio.vercel.app}"
SECRETS_FILE=".env.vercel.production.secrets"
VERCEL="npx vercel"

[[ -f .env ]] || { echo "Run this from the repository root (.env not found)."; exit 1; }

read_env() {
  local value
  value=$(grep -E "^$1=" "$2" 2>/dev/null | tail -1 | cut -d= -f2- || true)
  value="${value#\"}"
  printf '%s' "${value%\"}"
}

keep_or_generate() {
  local name="$1" bytes="$2" current
  current=$(read_env "$name" "$SECRETS_FILE")
  if [[ -n "$current" ]]; then printf '%s' "$current"; else openssl rand -hex "$bytes"; fi
}

MEMBERS="${1:-}"
if [[ -z "$MEMBERS" ]]; then
  CURRENT_MEMBERS=$(read_env HOUSEHOLD_MEMBERS "$SECRETS_FILE")
  read -r -p "Household member names, comma-separated [${CURRENT_MEMBERS:-trial members}]: " MEMBERS
  MEMBERS="${MEMBERS:-$CURRENT_MEMBERS}"
fi
[[ "$MEMBERS" != *'"'* ]] || { echo "Member names cannot contain double quotes."; exit 1; }

PAYLOAD_SECRET=$(keep_or_generate PAYLOAD_SECRET 32)
HOUSEHOLD_ACCESS_SECRET=$(keep_or_generate HOUSEHOLD_ACCESS_SECRET 32)
ALEX_KEY=$(read_env TRIAL_MEMBER_ALEX_ACCESS_KEY "$SECRETS_FILE")
SAM_KEY=$(read_env TRIAL_MEMBER_SAM_ACCESS_KEY "$SECRETS_FILE")
if [[ -z "$MEMBERS" ]]; then
  ALEX_KEY=$(keep_or_generate TRIAL_MEMBER_ALEX_ACCESS_KEY 24)
  SAM_KEY=$(keep_or_generate TRIAL_MEMBER_SAM_ACCESS_KEY 24)
fi
GOOGLE_GENERATIVE_AI_API_KEY=$(read_env GOOGLE_GENERATIVE_AI_API_KEY .env)
[[ -n "$GOOGLE_GENERATIVE_AI_API_KEY" ]] || { echo "GOOGLE_GENERATIVE_AI_API_KEY is missing in .env."; exit 1; }

umask 077
{
  echo "PAYLOAD_SECRET=$PAYLOAD_SECRET"
  echo "HOUSEHOLD_ACCESS_SECRET=$HOUSEHOLD_ACCESS_SECRET"
  [[ -z "$MEMBERS" ]] || echo "HOUSEHOLD_MEMBERS=\"$MEMBERS\""
  [[ -z "$ALEX_KEY" ]] || echo "TRIAL_MEMBER_ALEX_ACCESS_KEY=$ALEX_KEY"
  [[ -z "$SAM_KEY" ]] || echo "TRIAL_MEMBER_SAM_ACCESS_KEY=$SAM_KEY"
  echo "APP_ORIGIN=$APP_URL"
  echo "NEXT_PUBLIC_APP_URL=$APP_URL"
} > "$SECRETS_FILE"

if [[ -n "$MEMBERS" ]]; then
  # Validates the names and the secret with the same module as the build.
  npm run -s access:links -- "$SECRETS_FILE" > /dev/null \
    || { echo "Fix HOUSEHOLD_MEMBERS (1 to 6 distinct names) and re-run."; exit 1; }
fi

# Names only: `vercel env ls` shows no values without --json.
EXISTING=$($VERCEL env ls production 2>/dev/null | awk 'NR > 1 { print $1 }' || true)

# `vercel env rm` needs approval and `env add` fails for an existing name,
# so update existing variables and add new ones.
set_var() {
  local name="$1" value="$2" action
  if grep -qx "$name" <<<"$EXISTING"; then action=update; else action=add; fi
  if printf '%s' "$value" | $VERCEL env "$action" "$name" production --yes >/dev/null 2>&1; then
    echo "  ✓ $name ($action)"
  else
    echo "  ✗ $name (set it in the Vercel dashboard)"
  fi
}

echo "Setting production variables on Vercel for $APP_URL"
set_var PAYLOAD_SECRET "$PAYLOAD_SECRET"
if [[ -n "$MEMBERS" ]]; then
  set_var HOUSEHOLD_MEMBERS "$MEMBERS"
  set_var HOUSEHOLD_ACCESS_SECRET "$HOUSEHOLD_ACCESS_SECRET"
else
  set_var TRIAL_MEMBER_ALEX_ACCESS_KEY "$ALEX_KEY"
  set_var TRIAL_MEMBER_SAM_ACCESS_KEY "$SAM_KEY"
fi
set_var APP_ORIGIN "$APP_URL"
set_var NEXT_PUBLIC_APP_URL "$APP_URL"
set_var GOOGLE_GENERATIVE_AI_API_KEY "$GOOGLE_GENERATIVE_AI_API_KEY"

# Stored videos in Google Cloud Storage: only when .env names a bucket.
GCS_BUCKET=$(read_env GCS_BUCKET .env)
if [[ -n "$GCS_BUCKET" ]]; then
  for name in GCS_PROJECT_ID GCS_CLIENT_EMAIL GCS_PRIVATE_KEY; do
    [[ -n "$(read_env "$name" .env)" ]] || { echo "$name is missing in .env (needed with GCS_BUCKET)."; exit 1; }
  done
  set_var GCS_BUCKET "$GCS_BUCKET"
  set_var GCS_PROJECT_ID "$(read_env GCS_PROJECT_ID .env)"
  set_var GCS_CLIENT_EMAIL "$(read_env GCS_CLIENT_EMAIL .env)"
  set_var GCS_PRIVATE_KEY "$(read_env GCS_PRIVATE_KEY .env)"
fi

echo "Done. Values are in $SECRETS_FILE (gitignored)."
[[ -z "$MEMBERS" ]] || echo "Redeploy, then print the bootstrap member links with: npm run access:links"
