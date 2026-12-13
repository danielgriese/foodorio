#!/usr/bin/env bash
# Lists what parallel agent work can leave behind on this machine.
# It only lists; it stops and deletes nothing. See docs/agents/parallel-work.md.
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

echo "== Processes of this repo that outlived their parent =="
ps -Ao pid,ppid,etime,command | awk -v root="$ROOT" '$2 == 1 && index($0, root) { print substr($0, 1, 160) }'

echo "== Local databases (foodorio*) =="
if [ -f .env ]; then
  BASE=$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2- | tr -d '"' | sed -E 's#/[^/?]+(\?.*)?$##')
  PGCONNECT_TIMEOUT=5 psql "$BASE/postgres" -Atc \
    "select datname || '  ' || pg_size_pretty(pg_database_size(datname)) from pg_database where datname like 'foodorio%' order by 1" \
    2>/dev/null || echo "Postgres does not answer."
else
  echo "No .env here."
fi

echo "== Worktrees =="
git worktree list | tail -n +2
