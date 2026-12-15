---
"@oberoncms/core": minor
"@tohuhono/puck-blocks": minor
"create-oberon-app": patch
---

Add `oberonRichText()` with inline editing and a page-aware Oberon link picker, attach an RSC-safe
`fieldTransforms.richtext` pipeline rendering rich-text links through `@tohuhono/ui/link` in
`Render`, `Preview`, and `SharedComponentInstance`, and upgrade the default `Text` component to use
`oberonRichText()`.
