---
"@oberoncms/plugin-tailwind": patch
---

Reuse the `@tailwindcss/node` compiler across publishes within a plugin instance, reset it on error,
and serialize and coalesce concurrent style refreshes.
