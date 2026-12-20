# TanStack Query owns CMS server data

The CMS starts with an empty cache. Route loaders check access and missing targets. They pass route
parameters to the client.

Use oRPC query options for reads and mutations for writes. Invalidate affected resources after
success. If a refresh fails, offer a read retry. Keep migration progress in the operation that
started it. Keep form input, Puck state and browser drafts local. A background read must not replace
work in progress.

Clear the Query cache on 403 errors and on sign-out. Keep public rendering, Framework caches and
Release preview independent of this client.
