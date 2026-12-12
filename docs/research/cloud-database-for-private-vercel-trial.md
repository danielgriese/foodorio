# Cloud database for Foodorio's private Vercel trial

Research date: 2026-08-25

## Question

Which hosted SQL database is a good fit for Foodorio's first private-household trial on Vercel, preferably with no fixed cost at the expected usage, and what should the local and production migration workflow look like?

## Bottom line

Use **Neon Postgres through the Vercel Marketplace**, put both the Vercel Functions and the database in **Frankfurt**, and use the **pooled Neon connection string at runtime**. Use the local Docker Postgres instance for schema work and migration rehearsal.

Neon is the best fit for this particular trial because its current Free plan has no time limit or credit-card requirement, includes 0.5 GB storage and 100 CU-hours per project per month, and scales compute to zero after five minutes of inactivity. That is a better operational match for an intermittently used household app than Supabase Free, which can pause the entire project after a week of low activity. Neon is a Vercel-native Marketplace integration, so Vercel can provision it and inject credentials.

Supabase is also viable and offers substantially more than a database—Auth, Storage, Realtime, and APIs—but Foodorio does not currently need those services. Its Free plan's inactivity pausing creates an avoidable availability surprise for a private app. Turso is the lowest-change alternative because Foodorio already uses Payload's SQLite adapter and Turso provides hosted SQLite/libSQL, but Postgres gives the clearest production path and Payload's documented Postgres migration workflow.

Keeping local SQLite and production Postgres is technically possible at the application API level, but it is **not merely a per-environment connection-string switch**. Payload uses different adapter packages and dialect-specific generated migrations for SQLite and Postgres. For confidence that deployed migrations work, local development and CI should exercise Postgres too.

## Comparison

| Option | Free allowance and idle behavior | Vercel/serverless fit | Regions relevant to Foodorio | Main tradeoff |
| --- | --- | --- | --- | --- |
| **Neon Postgres** | $0, no time limit or card; 0.5 GB storage, 100 CU-hours/month per project, 5 GB transfer; compute scales to zero after 5 minutes idle | Vercel-native integration; credentials injected; PgBouncer pooled endpoint is available on Free and is intended for many transient connections | AWS Frankfurt is available | Cold-start latency after scale-to-zero; only 0.5 GB free storage, though ample for this trial |
| **Supabase Postgres** | $0; two active Free projects; 500 MB DB/project, 5 GB egress; low-activity projects may pause after 7 days and can be restored for one year | Vercel-native integration; shared Supavisor transaction pooler is available on Free for serverless traffic | Exact AWS Frankfurt and several other EU regions are available | Whole-project pausing is less friendly to an occasionally used household app; broader platform is unnecessary unless Auth/Storage/Realtime become useful |
| **Turso hosted SQLite/libSQL** | $0; 5 GB storage, 500M rows read and 10M rows written monthly; provider says databases stay responsive when inactive | Listed in Vercel Marketplace; directly compatible with the `@libsql/client` configuration used by Payload's SQLite adapter | Region choice should be confirmed while provisioning | Lowest code change, but keeps SQLite's concurrency/operational model and does not establish a Postgres migration path |

All allowances are provider terms as of the research date and can change. Before provisioning, re-check the linked pricing screens.

## Why Neon is the default recommendation

Vercel no longer sells its own first-party Postgres product. Existing Vercel Postgres databases were moved to Neon in December 2024, and new applications select external providers from the [Vercel Marketplace](https://vercel.com/docs/postgres). Marketplace database integrations are available on all Vercel plans and provide provisioning, environment-variable injection, monitoring links, and optional unified billing; Vercel currently lists Neon and Supabase among its Postgres integrations ([Vercel storage documentation](https://vercel.com/docs/marketplace-storage)).

Neon's current [pricing page](https://neon.com/pricing) describes the Free plan as $0 with no time limit and no credit card, with 100 CU-hours per project per month, 0.5 GB storage per project, compute up to 2 CU, 5 GB public network transfer, and a six-hour/1 GB restore window. Free compute becomes inactive after five minutes and scales to zero; idle time therefore consumes no CU-hours. The first request after idling must wake compute, so the tradeoff for zero idle cost is some cold-start latency.

The [Neon Vercel integration](https://vercel.com/marketplace/neon) is Vercel-native and can either create a Neon account billed through Vercel or link an existing account. Linking an existing account also enables a preview integration that can create a database branch for each preview deployment. Preview branches are attractive later, but are unnecessary for the first single-household production trial and can add compute/storage usage.

For Vercel Functions, use Neon's **pooled** connection string. Neon uses PgBouncer transaction pooling, supports it on all plans including Free, and documents support for up to 10,000 client connections ([Neon connection pooling](https://neon.com/docs/connect/connection-pooling)). Transaction pooling does not preserve session state and does not support features such as session-level advisory locks, `LISTEN`, or ordinary prepared statements. Use a direct connection for migration and administrative operations if a migration tool encounters those constraints.

Neon operates an AWS Frankfurt region, as shown in its [regional status documentation](https://neon.com/docs/introduction/status). Vercel advises placing Functions close to their database and defaults new projects to Washington, D.C. unless changed; Frankfurt is region code `fra1` ([Vercel Function region configuration](https://vercel.com/docs/functions/configuring-functions/region), [Vercel region list](https://vercel.com/docs/regions)). For a Brussels household and Frankfurt database, set the Vercel project Function region to Frankfurt rather than accepting the US default.

## When Supabase would be the better choice

Choose Supabase if Foodorio expects to adopt its integrated Auth, object Storage, Realtime, Edge Functions, or generated Data APIs soon. Every project includes a full Postgres database and these services are built around it ([Supabase database overview](https://supabase.com/docs/guides/database/overview)). Its [Vercel-native integration](https://vercel.com/marketplace/supabase) can provision a project, bill via Vercel, and inject pooled and non-pooling Postgres environment variables.

The current [Supabase pricing page](https://supabase.com/pricing) and [billing documentation](https://supabase.com/docs/guides/platform/billing-on-supabase) give Free accounts two active projects, 500 MB database size per project, 5 GB egress, 1 GB object storage, and 50,000 monthly active users. A Free database over 500 MB enters read-only mode ([database-size documentation](https://supabase.com/docs/guides/platform/database-size)).

The important household-app caveat is inactivity. Supabase says Free projects with insufficient user database activity over seven days may be automatically paused; typically a few user requests per day prevent it, and a paused project can be restored for one year ([project-pausing documentation](https://supabase.com/docs/guides/platform/free-project-pausing)). This is not database compute transparently sleeping and waking on the next request: the project is paused and must be restored. Paid projects are not subject to automatic inactivity pausing.

For Vercel runtime traffic, use Supabase's shared **Supavisor transaction pooler** on port 6543. Supabase explicitly recommends it for temporary clients such as serverless or edge functions; it is available on Free over IPv4. Use the direct connection for migrations, dumps, and native Postgres commands where IPv6 connectivity is available, or the shared pooler's session mode when direct IPv6 is unavailable. Transaction mode does not support prepared statements ([Supabase connection documentation](https://supabase.com/docs/guides/database/connecting-to-postgres)).

Supabase lets a project use a specific AWS region, including Frankfurt `eu-central-1`, Paris, Ireland, Stockholm, and others. Its broader generic “Europe” choice may place data in London or Zurich, so choose **specific Frankfurt** when EU location matters ([Supabase regions](https://supabase.com/docs/guides/platform/regions)).

## Turso as the low-change SQLite alternative

Payload's SQLite adapter uses `@libsql/client` and accepts both a URL and auth token ([Payload SQLite adapter](https://payloadcms.com/docs/database/sqlite)). That makes remote libSQL a natural way to retain one database dialect locally and in production. Turso is listed by Vercel as a Marketplace storage provider, and Turso's current [pricing](https://turso.tech/pricing?frequency=monthly) offers 5 GB storage, 500 million rows read, and 10 million rows written per month on Free. Turso says Free databases remain responsive while inactive, with no cold starts ([Turso plan announcement](https://turso.tech/blog/turso-cloud-debuts-the-new-developer-plan)).

This path probably requires only supplying the remote URL and `DATABASE_AUTH_TOKEN` in production, rather than changing Payload adapters. However, the detailed Payload/Turso deployment article is a community guide rather than authoritative Payload product documentation, so compatibility should be proven with a small deployment and migration test before committing. Turso is a good fallback if minimizing immediate change matters more than standardizing on Postgres.

## Payload adapter and migration implications

Foodorio currently imports `sqliteAdapter` from `@payloadcms/db-sqlite` and defaults `DATABASE_URL` to `file:./foodorio.db`. Payload supports SQLite and Postgres through separate Drizzle-backed adapter packages. Its [Postgres documentation](https://payloadcms.com/docs/database/postgres) requires `@payloadcms/db-postgres` with a pool connection string; Payload also documents `@payloadcms/db-vercel-postgres`, though the regular Postgres adapter is provider-neutral and is the clearer fit for Neon or Supabase.

Payload says a project can use only one adapter at a time ([Payload concepts](https://payloadcms.com/docs/getting-started/concepts)). Environment-based adapter selection is possible in configuration, but migrations themselves are dialect-specific: Payload's examples import `sql` and migration argument types from either `@payloadcms/db-postgres` or `@payloadcms/db-sqlite`, and execute through different database APIs. Consequently, maintaining SQLite development plus Postgres production either requires maintaining/testing two migration paths or accepting that local development does not test production DDL ([Payload migrations](https://payloadcms.com/docs/database/migrations)).

The robust workflow is:

1. Use local Docker Postgres for normal development and migration creation. Payload recommends development `push` mode for quickly syncing Postgres schema changes.
2. Commit generated Postgres migration files for every schema change.
3. Test from an empty local Postgres database by running `npm run payload migrate`; this proves a blank deployment can be created without seeded household data.
4. Run pending migrations against hosted Postgres as a separate controlled deployment/CI step using a direct/admin connection string, then deploy application code using the pooled runtime connection string.
5. Provision the real household explicitly after schema migration. Do not run the local seed automatically in production.

Payload also supports `prodMigrations`, which runs migrations when a long-running server initializes. Its documentation presents that as ideal for long-running servers; Vercel Functions can initialize concurrently, so a single pre-deploy migration job is the safer inference for a serverless deployment. The reviewed provider and Payload documentation does not itself prescribe a Vercel migration-job mechanism, so implementation should prove this workflow before real household data is entered.

SQLite can remain as an optional fast scratch mode, but it should not be the only validation environment once production uses Postgres.

## Proposed first-trial setup

1. Install Neon from the Vercel Marketplace on the Free plan.
2. Create the database in AWS Frankfurt and set Vercel Functions to `fra1`.
3. Keep separate secrets for the pooled application URL and direct migration URL; do not expose either to the browser.
4. Adopt Payload's provider-neutral Postgres adapter and use local Docker Postgres for development.
5. Create and test a baseline Postgres migration from an empty database.
6. Apply the migration to Neon, deploy, and only then run an explicit production provisioning command with the real household/operator inputs.
7. Configure usage notifications and periodically export a logical backup. Free plans provide limited recovery windows and should not be treated as the only copy of personally meaningful household data.

## Decision checkpoint

The single decision needed before implementation is whether the priority is:

- **Production confidence and a conventional SQL path:** Neon Postgres in production plus local Docker Postgres (recommended), or
- **Minimum adapter change:** Turso in production plus local SQLite.

Supabase becomes the preferred option only if its larger application platform is intentionally part of the near-term design or its inactivity pausing is acceptable.
