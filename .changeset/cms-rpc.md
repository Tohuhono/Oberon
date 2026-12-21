---
"@oberoncms/core": minor
"@oberoncms/plugin-nextjs": patch
"@oberoncms/plugin-tanstack": minor
"@oberoncms/plugin-flydrive": minor
"@oberoncms/plugin-uploadthing": minor
"create-oberon-app": minor
"@tohuhono/ui": patch
"@tohuhono/utils": patch
---

Use one CMS Handler and TanStack Query in Next.js and TanStack Start. Retry reads after a saved
change and keep the Editor document during refresh.

Breaking. Remove host action bindings and the provider action props. Follow the one-time migration
in the Configuration guide. Use resource methods such as `useOberonActions().pages.list()`. Server
actions return values directly and throw errors. Await Image creation before selection.
