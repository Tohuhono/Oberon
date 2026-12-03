---
"@oberoncms/plugin-pgsql": patch
---

Fix the PostgreSQL adapter `migrate` export to use `drizzle-orm/node-postgres/migrator` instead of
`drizzle-orm/libsql/migrator`, and expand Database Adapter contract test coverage.
