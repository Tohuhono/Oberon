# TanStack Query owns CMS server data

The CMS starts with an empty cache. Route loaders check access and missing targets. They pass route
parameters to the client.

Use oRPC query options in the components that consume the data, and use mutations for writes. Show a
spinner where data is consumed while loading, and report read failures with a toast while keeping
cached views mounted. Invalidate affected resources after success. Keep migration progress in the
operation that started it. Keep form input, Puck state and browser drafts local. A background read
must not replace work in progress.

Clear the Query cache on 403 errors and on sign-out. Keep public rendering, Framework caches and
Release preview independent of this client.
