---
"@oberoncms/core": minor
"@oberoncms/sqlite": minor
"@oberoncms/plugin-development": minor
"@oberoncms/plugin-nextjs": minor
"@oberoncms/plugin-pgsql": minor
"@oberoncms/plugin-tailwind": minor
"@oberoncms/plugin-tanstack": minor
"@oberoncms/plugin-turso": minor
"create-oberon-app": minor
---

Add server-side Component Revisions, Unpublish, Page path renames, and batched Releases with
authenticated single-Component and whole-site Release overlay previews.

Breaking. Replace single-table Component storage with four collections (`pages`, `components`,
`revisions`, `releases`) with dissociated Page paths and materialized `publishedData`. Update custom
Database Plugins and action transports to implement the new Component, Revision, Page route, and
Release operations and `pathTag`/`componentTag` cache namespaces.
