# Parallel work

Several agents work in this repo at the same time: one coordinator in the main
checkout, builders in worktrees under `.claude/worktrees/`. All share one local
Postgres (Docker, `max_connections` = 100) and one machine. Each rule below
comes from a failure that cost time.

## Builder in a worktree

**Leave the machine as you found it.** Your report ends with a `Leftovers`
line that lists every process, database and file you created and did not
remove. An empty list is the goal.

- **Ports.** `3100` is the owner's dev server. Use the port your brief names,
  or a free port from `3110` to `3199`.
- **Processes.** Record the PID of each process you start. Stop each one by
  PID before your report. Then run `scripts/dev-leftovers.sh`; it lists
  processes of this repo that outlived their parent.
- **Database.** Copy `.env` from the main checkout and change only the
  database name in `DATABASE_URL`, to `foodorio_wt_<topic>`. Drop that
  database before your report. Keep `.env` values out of output and commits.
- **Local database versus migrations.** A dev database gets its schema from
  Payload's dev push and holds no migration records, so `npm run migrate`
  fails on it. Verify a migration on a new empty database with
  `NODE_ENV=production npm run migrate`, then drop that database.
- **Migrations.** One branch at a time adds a migration. Before
  `npm run migrate:create`, merge `origin/main`, so your migration and its
  snapshot come after the latest one. If `main` gets a new migration before
  your branch merges: merge `main`, delete your migration files, restore
  `src/migrations/index.ts` from `main`, and create the migration again.
  Keep schema changes in one commit of their own.
- **Tests.** Run `npm run test:integration` through npm, so the global setup
  runs. Each run uses its own databases and at most 18 connections, so
  parallel runs are safe. A run that stops at once with "Postgres … does not
  answer" means the local Postgres is down: report that, and leave Docker to
  the owner.
- **Delivery.** Commit on your worktree branch. The coordinator merges and
  pushes.

## Coordinator

- **Brief by pointer.** A builder brief names this file and gives only what
  is specific: goal, files, port, database topic, done criteria.
- **One migration in flight.** When two briefs both change the schema, tell
  the second builder which migration comes first, or start it after the
  first one merges.
- **Verify on the merged state.** After each merge run typecheck, lint, build
  and the integration suite in the main checkout before the push.
- **A dirty main checkout belongs to the owner.** Merge in a worktree and
  push from there; leave the owner's uncommitted files alone.
- **A silent subagent may be dead.** A machine stall or an app restart can
  interrupt a subagent without an end mark, and its task then counts up for
  hours. When a subagent is silent past its expected time, look at the last
  timestamp in its transcript. If it is stale, read its branch, take over or
  restart the work, and stop the task entry.
- **Sweep after each merge.** Run `scripts/dev-leftovers.sh`. Stop the
  processes and drop the `foodorio_wt_*` databases of merged work. Ask the
  owner before you delete anything that an agent of yours did not create.

## Why the dev and build scripts set `NEXT_TELEMETRY_DISABLED`

With telemetry on, each `next dev` and `next build` leaves a detached
`telemetry/detached-flush` process. In this repo that process starts the
Workflow builder's esbuild service and never exits. 14 of them collected in
one day.
