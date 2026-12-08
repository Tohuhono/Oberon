# Architecture references

Read the maintained public documentation instead of duplicating API descriptions here:

- [Configuration](../apps/documentation/src/content/docs/configuration.mdx): config, runtime,
  bootstrap, and framework integration.
- [Plugin shape](../apps/documentation/src/content/docs/plugins/custom/plugin-shape.mdx):
  composition and lifecycle.
- [Adapter hooks](../apps/documentation/src/content/docs/plugins/custom/adapter-hooks.mdx): method
  contracts and middleware.
- [Handler hooks](../apps/documentation/src/content/docs/plugins/custom/handler-hooks.mdx): dispatch
  and framework routes.
- [Authentication](../apps/documentation/src/content/docs/plugins/auth.mdx): sessions and
  permissions.
- [Repository layout](../README.md#repository-layout): workspace ownership.

## Repository-specific wiring

| Surface             | Server config                                                                           |
| ------------------- | --------------------------------------------------------------------------------------- |
| Next.js Playground  | [`apps/playground/oberon/config.ts`](../apps/playground/oberon/config.ts)               |
| TanStack Playground | [`apps/newground/src/oberon/config.ts`](../apps/newground/src/oberon/config.ts)         |
| Documentation demo  | [`apps/documentation/src/oberon/config.ts`](../apps/documentation/src/oberon/config.ts) |
| Next.js recipe      | [`recipes/nextjs/oberon/config.ts`](../recipes/nextjs/oberon/config.ts)                 |
| TanStack recipe     | [`recipes/tanstack/oberon/config.ts`](../recipes/tanstack/oberon/config.ts)             |

Use [CONTEXT.md](CONTEXT.md) for domain names. Read relevant `.agents/adr/` decisions when present.

## Database migrations

The Development, Turso, and PostgreSQL Plugins each own the migration history in their
`src/db/migrations` folder. The Development and Turso Plugins use the shared schema from
`@oberoncms/sqlite/schema`. Run `pnpm generate:migrations` from the repository root. Turbo builds
the Plugins' workspace dependencies before it runs Drizzle Kit. Regenerate unmerged schema
migrations when the schema changes so Drizzle Kit's `snapshot.json` stays accurate. Never squash or
edit migrations already merged to `main`, because production databases deploy from `main`. Add
minimal structural SQL backfills to a generated `migration.sql` without editing `snapshot.json` when
Drizzle Kit cannot infer how to preserve existing rows across table or column changes. Keep JSON
blob and component prop migrations in bootstrap or application code rather than SQL.
