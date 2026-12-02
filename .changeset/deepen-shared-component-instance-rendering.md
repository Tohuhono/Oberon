---
"@oberoncms/core": minor
"@oberoncms/plugin-tailwind": patch
---

Consolidate Shared component Instance rendering and Exposed prop handling inside `@oberoncms/core`,
export `isExposedPropKey`, and use it in `@oberoncms/plugin-tailwind` when collecting Exposed prop
styles.
