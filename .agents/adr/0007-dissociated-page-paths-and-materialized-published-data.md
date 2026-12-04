# Dissociate Page paths from Component keys and materialize published data without joins or foreign keys

Oberon stores Pages, Components, Revisions, and Releases across four collections (`pages`,
`components`, `revisions`, `releases`) with no foreign keys and no joins. `pages` maps a Page's
mutable public `path` to an immutable `componentKey`; `components` holds `latestRevisionId` as a
pointer alongside materialized `publishedRevisionId` and `publishedData`; `revisions` is an
immutable history keyed by composite `(componentKey, revisionId)` (time-ordered) with no secondary
indexes; `releases` stores batched publication and path-rename entries in a JSON map keyed by
`componentKey`.

Public read latency is solved by CDN and framework caching (`pathTag(path)` and
`componentTag(componentKey)`), not relational normalization. Avoiding foreign keys and joins keeps
non-relational and KV Database Plugins straightforward to implement (see ADR-0005), while
materializing `publishedData` on `components` keeps cold public misses and Tailwind scans to a
single primary-key read or scan without cross-collection drift.

## Considered options

- **Pointer-only `components` (`publishedRevisionId` without `publishedData`)**: Forces two
  sequential DB roundtrips on every cold public miss and two-step Tailwind scans when joins are
  avoided.
- **Dual-blob `components` (`currentData` and `publishedData`)**: Doubles item size on cold public
  reads in whole-item KV/NoSQL stores and writes every saved JSON blob twice.
- **Separate `published_components` projection table**: Adds cross-collection drift risk on publish,
  unpublish, rename, delete, and migration.
- **Natural-key `components.key` as Page path**: Couples Page history and Shared component
  references to mutable URLs and requires cascading renames across revisions.
