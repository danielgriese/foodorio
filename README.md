# Foodorio

A mobile-responsive Next.js application with an embedded Payload CMS.

## Local development

1. Copy `.env.example` to `.env.local`.
2. Replace `PAYLOAD_SECRET` with a long random value.
3. Install dependencies with `npm install`.
4. Start the app with `npm run dev`.

The application runs at [http://localhost:3000](http://localhost:3000). Payload's
admin panel runs at [http://localhost:3000/admin](http://localhost:3000/admin);
the first visit creates the initial administrator.

## Database

Payload uses PostgreSQL locally and in production. Create a local `foodorio`
database and configure its connection URL:

```env
DATABASE_URL=postgresql://postgres:your-local-password@localhost:5432/foodorio
```

Production uses a managed PostgreSQL database. Vercel runtime traffic should use
the provider's pooled URL; schema migrations should use its direct URL.

Payload pushes schema changes automatically outside production. Before a
production deployment, generate and commit a migration, verify it against an
empty local database, and apply it to production as a separate controlled step.

The Home POC stores explicit Household-owned `sources` and `recipes` alongside
the provisioned Household membership records. Product reads and writes go
through the Household access module; Payload's `users` collection remains an
operator-only administration identity.

## Capture (recipes from links)

Members paste a recipe link; Foodorio creates a Capture draft at once and reads
the page in the background. The pipeline is a durable
[Workflow SDK](https://workflow-sdk.dev) run
(`src/workflows/capture-extraction.ts`): fetch → structured data (JSON-LD,
microdata, page metadata) → model-assisted fallback → cache the main image →
mark the draft ready or failed. Members review the draft, then save it to the
Try queue or the library.

- `OPENAI_API_KEY` enables model-assisted extraction for pages without
  structured recipe data. `OPENAI_EXTRACTION_MODEL` overrides the model id.
  Without a key, such pages produce a draft with a warning to complete it by hand.
- Locally, Workflow runs store their state in `.workflow-data/`, and cached
  images are written to `media/`. Both folders are gitignored. Inspect runs with
  `npx workflow web`.
- New extraction adapters go in `src/extraction/adapters/` (see the seam
  comment in `src/extraction/types.ts`).

## Home POC trial

Follow the [Home POC trial handoff](docs/specs/2026-08-13-home-poc-trial-handoff.md)
to provision the fixed two-member Household, distribute its distinct product
access paths, and record the separate two-week validation evidence.

## Commands

```bash
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
npm run generate:graphql
npm run generate:types
npm run generate:importmap
npm run migrate:create
npm run migrate:status
npm run migrate
```
