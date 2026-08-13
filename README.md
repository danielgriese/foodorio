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

Payload requires a database adapter. This project temporarily uses SQLite so
local development needs no external service:

```env
DATABASE_URL=file:./foodorio.db
```

The adapter boundary lives in `src/payload/database.ts`. Replace only that
module and its package when the production database is chosen:

- `@payloadcms/db-postgres` for PostgreSQL
- `@payloadcms/db-mongodb` for MongoDB
- `@payloadcms/db-sqlite` for SQLite or a libSQL-compatible service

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
```
