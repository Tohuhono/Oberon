---
"@oberoncms/core": minor
"@tohuhono/puck-blocks": minor
"create-oberon-app": patch
---

Add `oberonRichText()` with inline editing and an optional page-aware Oberon link picker, support
overridable `fieldTransforms` on `OberonClientConfig` with an RSC-safe default `richtext` transform
rendering links through `@tohuhono/ui/link`, and upgrade the default `Text` component to use
`oberonRichText()`.
