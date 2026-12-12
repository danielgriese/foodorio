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
