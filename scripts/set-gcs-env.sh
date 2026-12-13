#!/usr/bin/env bash
#
# Gives Foodorio access to its Google Cloud Storage bucket. Run it yourself
# from the repository root (the folder with .env and .vercel): it handles a
# secret.
#
#   ./scripts/set-gcs-env.sh ~/Downloads/key.json            # bucket "foodorio"
#   ./scripts/set-gcs-env.sh ~/Downloads/key.json my-bucket
#
# - Reads the service account JSON key file you downloaded from Google Cloud.
# - Sets GCS_BUCKET, GCS_PROJECT_ID, GCS_CLIENT_EMAIL and GCS_PRIVATE_KEY on
#   the linked Vercel project for production.
# - Writes the same four values to the local .env (gitignored), replacing
#   earlier GCS_ lines.
# - Never prints the private key.
#
# The private key is stored on one line with `\n` for each line break; the
# app turns `\n` back into line breaks.
# Afterwards, delete the key file or move it into your password manager.

set -euo pipefail

KEY_FILE="${1:-}"
BUCKET="${2:-foodorio}"
ENV_FILE=".env"
VERCEL="npx vercel"

[[ -n "$KEY_FILE" ]] || { echo "Usage: $0 <service-account-key.json> [bucket]"; exit 1; }
[[ -f "$KEY_FILE" ]] || { echo "Key file not found: $KEY_FILE"; exit 1; }
[[ -f "$ENV_FILE" ]] || { echo "Run this from the repository root (.env not found)."; exit 1; }
[[ "$BUCKET" =~ ^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$ ]] || { echo "Not a bucket name: $BUCKET"; exit 1; }

# Prints one field of the key file; the private key on one line with \n.
key_field() {
  node -e '
    const key = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
    const value = key[process.argv[2]];
    if (key.type !== "service_account" || typeof value !== "string" || !value) process.exit(1);
    process.stdout.write(value.trim().replace(/\r?\n/g, "\\n"));
  ' "$KEY_FILE" "$1"
}

PROJECT_ID=$(key_field project_id) || { echo "The file is not a service account key (project_id)."; exit 1; }
CLIENT_EMAIL=$(key_field client_email) || { echo "The file is not a service account key (client_email)."; exit 1; }
PRIVATE_KEY=$(key_field private_key) || { echo "The file is not a service account key (private_key)."; exit 1; }
[[ "$PRIVATE_KEY" == "-----BEGIN PRIVATE KEY-----"* ]] || { echo "The private key has an unexpected form."; exit 1; }

echo "Service account: $CLIENT_EMAIL"
echo "Project:         $PROJECT_ID"
echo "Bucket:          $BUCKET"

# Local .env: drop earlier GCS_ lines, then append the four values.
umask 077
TMP_FILE=$(mktemp)
trap 'rm -f "$TMP_FILE"' EXIT
grep -v -E '^GCS_(BUCKET|PROJECT_ID|CLIENT_EMAIL|PRIVATE_KEY)=' "$ENV_FILE" > "$TMP_FILE" || true
{
  echo "GCS_BUCKET=$BUCKET"
  echo "GCS_PROJECT_ID=$PROJECT_ID"
  echo "GCS_CLIENT_EMAIL=$CLIENT_EMAIL"
  echo "GCS_PRIVATE_KEY=\"$PRIVATE_KEY\""
} >> "$TMP_FILE"
cat "$TMP_FILE" > "$ENV_FILE"
echo "  ✓ $ENV_FILE (4 values)"

# Names only: `vercel env ls` shows no values without --json.
EXISTING=$($VERCEL env ls production 2>/dev/null | awk 'NR > 1 { print $1 }' || true)

set_var() {
  local name="$1" value="$2" action
  if grep -qx "$name" <<<"$EXISTING"; then action=update; else action=add; fi
  if printf '%s' "$value" | $VERCEL env "$action" "$name" production --yes >/dev/null 2>&1; then
    echo "  ✓ $name ($action)"
  else
    echo "  ✗ $name (set it in the Vercel dashboard)"
    FAILED=1
  fi
}

FAILED=0
echo "Setting production variables on Vercel"
set_var GCS_BUCKET "$BUCKET"
set_var GCS_PROJECT_ID "$PROJECT_ID"
set_var GCS_CLIENT_EMAIL "$CLIENT_EMAIL"
set_var GCS_PRIVATE_KEY "$PRIVATE_KEY"

if [[ "$FAILED" == 1 ]]; then
  echo "Some Vercel variables failed. The local .env is complete."
  exit 1
fi
echo "Done. Now delete the key file, or move it into your password manager:"
echo "  rm \"$KEY_FILE\""
