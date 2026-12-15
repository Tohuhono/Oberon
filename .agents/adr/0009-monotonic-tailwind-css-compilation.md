# Keep `@oberoncms/plugin-tailwind` compilation monotonic between bootstraps

`@oberoncms/plugin-tailwind` reuses its in-memory Tailwind v4 compiler instance without tracking or
invalidating removed classes, and merges newly published classes into the stored class list without
pruning unused classes until the next bootstrap.

In production, faster publishes, fewer compiler rebuilds, and stable cached CSS assets outweigh the
small stylesheet growth from keeping a few removed utility classes until the next deploy or
bootstrap. Development sessions are transient, so temporary growth in a reused compiler does not
justify cache-invalidation complexity.

## Considered options

- Track compiled classes in memory and reset the cached compiler whenever a class disappears. This
  adds state and rebuild overhead to strip a few classes that a fresh build or bootstrap already
  reconciles.
- Re-scan all published Components and recompile from scratch on every publish, unpublish, or
  delete. This increases publish latency and churns cached stylesheet URLs on removals.
