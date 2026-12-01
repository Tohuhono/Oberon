---
"@oberoncms/plugin-tailwind": patch
---

Collect Tailwind classes incrementally from Component additions and updates without reading every
published Component, reconcile the full class list during bootstrap, and keep the previous
stylesheet available while surfacing a client-readable error if refresh fails.
