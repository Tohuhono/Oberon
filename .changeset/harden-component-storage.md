---
"@oberoncms/core": patch
"@oberoncms/sqlite": patch
"@oberoncms/plugin-pgsql": patch
"@oberoncms/plugin-nextjs": patch
---

Allow `listComponents` to omit its Component type filter, parse `getComponent` rows with
`ComponentRecordSchema`, and reject `updateComponent` key conflicts with a different Component type.
