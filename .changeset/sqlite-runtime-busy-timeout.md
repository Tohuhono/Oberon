---
"@oberoncms/plugin-development": patch
---

Configure SQLite `timeout: 5000` on the runtime libSQL client so `busy_timeout` is active on runtime
connections, not only during bootstrap.
