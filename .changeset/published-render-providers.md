---
"@oberoncms/core": minor
"@oberoncms/plugin-nextjs": patch
"@oberoncms/plugin-tanstack": patch
---

Supply `LinkContext` and `ImageContext` to published Pages rendered through `initOberon`'s `Render`
component via plugin-contributed `renderProvider` wrappers, matching CMS Preview behavior across
Next.js and TanStack Start.
