# @oberoncms/plugin-tailwind

## 0.22.0

### Minor Changes

- 61b8438: Store Pages as Component records of type `page`. Migrate existing Pages with their paths,
  Puck data, and publication metadata.

  Breaking. Replace Page-specific Adapter capabilities, actions, and schemas with Component
  operations. Update custom Plugins and action transports to use the new operations. `getComponent`
  reads a record by key, and `listComponents` lists metadata by type. Use `updateComponent` in
  Plugins and `publishComponent` in action transports. Use `componentTag` for Component cache tags.

- 6348d5e: Add server-side Component Revisions, Unpublish, Page path renames, and batched Releases
  with authenticated single-Component and whole-site Release overlay previews.

  Breaking. Replace single-table Component storage with four collections (`pages`, `components`,
  `revisions`, `releases`) with dissociated Page paths and materialized `publishedData`. Update
  custom Database Plugins and action transports to implement the new Component, Revision, Page
  route, and Release operations and `pathTag`/`componentTag` cache namespaces.

- 6e8aeaa: Add a Shared components library so authors can reuse published trees with per-instance
  props and slots. `initOberon` returns `{ adapter, Render }`, binding a server component that
  resolves referenced Shared components automatically. Editors and public routes render instances
  from the current published Shared component. Authors can delete Shared components that are in use.
  The editor shows unavailable references and exposure targets, and public output omits unavailable
  content. The Tailwind Plugin collects Exposed `className` values and Instance-owned content.
  Component data migrations cover Shared components and Pages.
- fb64f67: Replace `@tailwindcss/node` runtime filesystem resolution with pure-JS `tailwindcss`
  compilation and build-time `app.css` bundling (`withTailwind` for Next.js Turbopack,
  `oberonTailwind` for Vite, and `createTailwindPlugin({ css })` replacing the zero-config `plugin`
  export).

### Patch Changes

- 6cf3e45: Consolidate Shared component Instance rendering and Exposed prop handling inside
  `@oberoncms/core`, export `isExposedPropKey`, and use it in `@oberoncms/plugin-tailwind` when
  collecting Exposed prop styles.
- aa5944a: Update published packages to the latest dependency versions.
- 905159f: Reuse the `@tailwindcss/node` compiler across publishes within a plugin instance, reset
  it on error, and serialize and coalesce concurrent style refreshes.
- 78d81c6: Collect Tailwind classes incrementally from Component additions and updates without
  reading every published Component, reconcile the full class list during bootstrap, and keep the
  previous stylesheet available while surfacing a client-readable error if refresh fails.
- 48e3a22: Apply stricter lint rules, remove variable shadowing, and keep editor, calendar, and
  chart component identities stable.
- ad9784e: Update package dependencies, enable Vite library build sourcemaps, and filter out limited
  toasts in `Toaster`.
- Updated dependencies [4263162]
- Updated dependencies [176aea3]
- Updated dependencies [949f2a8]
- Updated dependencies [22dcfae]
- Updated dependencies [6cf3e45]
- Updated dependencies [9caa019]
- Updated dependencies [515a5e0]
- Updated dependencies [a12a991]
- Updated dependencies [165cc32]
- Updated dependencies [a9f10da]
- Updated dependencies [aa5944a]
- Updated dependencies [61b8438]
- Updated dependencies [a0c6431]
- Updated dependencies [7bd001a]
- Updated dependencies [4981f75]
- Updated dependencies [83508f0]
- Updated dependencies [0d5f7b8]
- Updated dependencies [1ed8a0b]
- Updated dependencies [6348d5e]
- Updated dependencies [6e8aeaa]
- Updated dependencies [3989a8f]
- Updated dependencies [123cf94]
- Updated dependencies [94082c5]
- Updated dependencies [48e3a22]
- Updated dependencies [ad9784e]
  - @oberoncms/core@0.22.0

## 0.21.0

### Minor Changes

- 1037113: Use one final Adapter throughout Plugin composition. Adapter hooks now receive a
  late-bound `getAdapter` function and object-shaped method payloads, while the Adapter exposes
  reusable `can`, `will`, and `whoWill` authorization capabilities for action orchestration.
  Framework action bridges now validate every action through an independently evolvable schema,
  including explicit undefined schemas for actions that currently have no payload.
- 1037113: Migrate Plugins to declarative phase-based definitions. Adapter hooks now initialize with
  the final composed adapter and preceding implementation, then receive the original method
  arguments. Plugin phase factories receive a late-bound Adapter getter, closure-bound Bootstrap
  hooks run sequentially, Handler factories receive the final augmented Adapter, and framework
  action entrypoints validate input before authorized actions call Adapter methods. Runtime setup
  now returns the Adapter directly through `initAdapter(config)`, with explicit
  `createActionHandler(adapter)` and `createRestHandler(adapter)` projections. Bootstrap remains an
  independent `bootstrapOberon(config)` lifecycle.

### Patch Changes

- 4d7244e: Refresh dependencies and tooling, adapt login and UI components to updated APIs, and
  preserve documentation routing and build compatibility.
- e146b23: Replace deprecated Zod APIs while preserving email validation, installer feedback, and
  arbitrary Page data fields.

  Refresh direct dependencies to their latest releases.

  Clean up seeded Pages and Users after failures. Make explicit development database resets
  invalidate bootstrap and dependent build caches without changing normal bootstrap behavior or
  shared workflow cache keys.

- e4553af: Export `pageTag` from core to create stable Page cache tags.

  Hash Tailwind stylesheets from their CSS content and retain previous stylesheet URLs for cached
  Pages.

  Revalidate the affected Next.js Page's public, editor, and preview paths after creation,
  publication, and deletion without expiring unrelated Page reads.

- Updated dependencies [67b584a]
- Updated dependencies [1037113]
- Updated dependencies [1037113]
- Updated dependencies [1037113]
- Updated dependencies [4d7244e]
- Updated dependencies [e146b23]
- Updated dependencies [2b4526a]
- Updated dependencies [cac4747]
- Updated dependencies [e4553af]
  - @oberoncms/core@0.21.0

## 0.20.0

### Minor Changes

- 4b794ca: Moved nextjs caching into the new nextjs plugin

### Patch Changes

- 7e48e64: Add follow-up updates for the Next.js decoupling work across docs and playground
  examples, and align SQLite/PostgreSQL adapters and plugin integration tests with the new core
  handler boundaries.
- 929bc33: Moved from prettier and eslint to oxc
- Updated dependencies [4b794ca]
- Updated dependencies [2f7a0c2]
- Updated dependencies [2f7a0c2]
- Updated dependencies [7e48e64]
- Updated dependencies [929bc33]
- Updated dependencies [5ff8413]
  - @oberoncms/core@0.20.0

## 0.19.1

### Patch Changes

- @oberoncms/core@0.19.1

## 0.19.0

### Minor Changes

- 20820f4: Promote the repo to the Better Auth model across core packages, plugins, docs, recipes,
  and app scaffolds.

  This release removes remaining Auth.js/NextAuth assumptions, standardizes auth adapter
  expectations, and aligns setup guidance around Better Auth as the supported path.

  Risks and implications:
  - Integrations still relying on Auth.js/NextAuth-specific behavior may require configuration and
    implementation updates.
  - Auth adapter implementations must match the updated user-table/auth contract expectations across
    sqlite and pgsql paths.
  - Existing user schemas with provider-specific fields may need to be reduced or remapped to the
    active Better Auth model.
  - Environment variables, callback handling, and session/user lifecycle behavior should be reviewed
    during upgrade to avoid auth regressions.

  Treat this as a coordinated upgrade across core, plugins, recipes, and app scaffolds rather than a
  piecemeal patch.

### Patch Changes

- Updated dependencies [1858e24]
- Updated dependencies [20820f4]
- Updated dependencies [65abaa0]
- Updated dependencies [fb4d240]
- Updated dependencies [65abaa0]
- Updated dependencies [65abaa0]
  - @oberoncms/core@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [ad993d0]
- Updated dependencies [0e72818]
- Updated dependencies [6e8ba23]
  - @oberoncms/core@0.18.1

## 0.18.0

### Minor Changes

- 8109ea8: Add a dynamic Tailwind plugin, expose public plugin settings through the core adapter,
  and scaffold the Tailwind plugin into new apps.

### Patch Changes

- 8109ea8: Fix Tailwind compiler loading, seed the welcome block on initial pages, and make
  Playwright smoke report uploads rerun-safe.
- fc1747c: Refactor the tailwind plugin to simplify style syncing and serve immutable hashed css
  assets from path-based endpoints.
- Updated dependencies [a73560b]
- Updated dependencies [8109ea8]
- Updated dependencies [b654991]
- Updated dependencies [8109ea8]
- Updated dependencies [a4578f6]
- Updated dependencies [a011a89]
- Updated dependencies [28aa7e5]
- Updated dependencies [48de893]
- Updated dependencies [aa5371a]
- Updated dependencies [36a3b7e]
- Updated dependencies [237d393]
  - @oberoncms/core@0.18.0
