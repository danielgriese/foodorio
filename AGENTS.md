## Agent skills

### Issue tracker

Issues and PRDs are tracked in GitHub Issues using the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Triage uses the five default canonical label names. See `docs/agents/triage-labels.md`.

### Domain docs

Domain documentation uses the single-context layout. See `docs/agents/domain.md`.

### Client data access

Use TanStack Query, `graphql-request`, and GraphQL Code Generator for client GraphQL access. Keep request lifecycle, caching, and GraphQL types library-managed, and run `npm run generate:graphql` after schema or operation changes. Prefer established libraries for infrastructure; when library choice or fit is uncertain, ask the user before implementation.

### Parallel work

Before you work in a worktree, start a dev server, create a database, add a migration, or brief a subagent, read `docs/agents/parallel-work.md`.

### Interface texts

Every text a Household member sees comes from the JSON files in `src/i18n/locales` (English and German, i18next). Before you add or change a text, read `docs/i18n.md`; it holds the rules and the German glossary for the domain words.
