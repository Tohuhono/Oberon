---
"@oberoncms/core": minor
"@oberoncms/plugin-nextjs": patch
"@oberoncms/plugin-tailwind": minor
---

Add a Shared components library so authors can reuse published trees with per-instance props and
slots. Editors and public routes render instances from the current published Shared component.
Authors can delete Shared components that are in use. The editor shows unavailable references and
exposure targets, and public output omits unavailable content. The Tailwind Plugin collects Exposed
`className` values and Instance-owned content. Component data migrations cover Shared components and
Pages.
