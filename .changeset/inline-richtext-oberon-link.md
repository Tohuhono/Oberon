---
"@oberoncms/core": minor
"@tohuhono/puck-blocks": minor
"create-oberon-app": patch
---

Add `oberonRichText()` with inline editing, opt-in Tiptap JSON output, and an optional page-aware
Oberon link picker; support overridable `fieldTransforms` on `OberonClientConfig` with an RSC-safe
`@tiptap/static-renderer` default `richtext` transform rendering links through `@tohuhono/ui/link`;
upgrade the default `Text` component; and scaffold the Puck JSON patch for `pnpm` (with HTML
fallback for `npm`/`yarn`) in `create-oberon-app`.
