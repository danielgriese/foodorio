#!/usr/bin/env bash
#
# Sets Foodorio's production environment variables on the linked Vercel
# project. Run it yourself from the repository root: it handles secrets.
#
# - Generates PAYLOAD_SECRET and the two trial access keys (kept on re-runs).
# - Copies OPENAI_API_KEY from .env.
# - Never prints a secret value.
#
# The generated values are also stored in .env.vercel.production.secrets
# (gitignored) so the provisioning command can run against production later.

set -euo pipefail

APP_URL="${APP_URL:-https://foodorio-belgotech-214105be.vercel.app}"
SECRETS_FILE=".env.vercel.production.secrets"
VERCEL="npx vercel"

[[ -f .env ]] || { echo "Run this from the repository root (.env not found)."; exit 1; }

read_env() { grep -E "^$1=" "$2" 2>/dev/null | tail -1 | cut -d= -f2- || true; }

keep_or_generate() {
  local name="$1" bytes="$2" current
  current=$(read_env "$name" "$SECRETS_FILE")
  if [[ -n "$current" ]]; then printf '%s' "$current"; else openssl rand -hex "$bytes"; fi
}

PAYLOAD_SECRET=$(keep_or_generate PAYLOAD_SECRET 32)
ALEX_KEY=$(keep_or_generate TRIAL_MEMBER_ALEX_ACCESS_KEY 24)
SAM_KEY=$(keep_or_generate TRIAL_MEMBER_SAM_ACCESS_KEY 24)
OPENAI_API_KEY=$(read_env OPENAI_API_KEY .env)
[[ -n "$OPENAI_API_KEY" ]] || { echo "OPENAI_API_KEY is missing in .env."; exit 1; }

umask 077
cat > "$SECRETS_FILE" <<EOF
PAYLOAD_SECRET=$PAYLOAD_SECRET
TRIAL_MEMBER_ALEX_ACCESS_KEY=$ALEX_KEY
TRIAL_MEMBER_SAM_ACCESS_KEY=$SAM_KEY
APP_ORIGIN=$APP_URL
NEXT_PUBLIC_APP_URL=$APP_URL
EOF

set_var() {
  local name="$1" value="$2"
  $VERCEL env rm "$name" production --yes >/dev/null 2>&1 || true
  if printf '%s' "$value" | $VERCEL env add "$name" production >/dev/null 2>&1; then
    echo "  ✓ $name"
  else
    echo "  ✗ $name (set it in the Vercel dashboard)"
  fi
}

echo "Setting production variables on Vercel for $APP_URL"
set_var PAYLOAD_SECRET "$PAYLOAD_SECRET"
set_var TRIAL_MEMBER_ALEX_ACCESS_KEY "$ALEX_KEY"
set_var TRIAL_MEMBER_SAM_ACCESS_KEY "$SAM_KEY"
set_var APP_ORIGIN "$APP_URL"
set_var NEXT_PUBLIC_APP_URL "$APP_URL"
set_var OPENAI_API_KEY "$OPENAI_API_KEY"

echo "Done. Generated values are in $SECRETS_FILE (gitignored)."
