# @oberoncms/plugin-pgsql

## 0.13.0

### Minor Changes

- fd254b5: Upgrade Drizzle ORM and Kit to 1.0.0-rc.6. Convert the existing migration histories to
  the v1 folder format and preserve their SQL and the Page storage schema. Generate migrations from
  each database Plugin's schema entry point after its workspace dependencies build. Store the
  migrations with the Plugin that applies them.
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

### Patch Changes

- a12a991: Allow `listComponents` to omit its Component type filter, parse `getComponent` rows with
  `ComponentRecordSchema`, and reject `updateComponent` key conflicts with a different Component
  type.
- aa5944a: Update published packages to the latest dependency versions.
- 85582ed: Fix the PostgreSQL adapter `migrate` export to use `drizzle-orm/node-postgres/migrator`
  instead of `drizzle-orm/libsql/migrator`, and expand Database Adapter contract test coverage.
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

## 0.12.0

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

## 0.11.0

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

## 0.10.1

### Patch Changes

- @oberoncms/core@0.19.1

## 0.10.0

### Minor Changes

- ffd5ddf: Moved postgres db client to lazy instation to avoid errors development mode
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

- fb4d240: Remove remaining Auth.js/NextAuth coupling from core and database plugins, standardize
  user-table methods under auth adapters for sqlite and pgsql, and align docs with the current auth
  model, including reducing auth user schemas to active columns only.
- Updated dependencies [1858e24]
- Updated dependencies [20820f4]
- Updated dependencies [65abaa0]
- Updated dependencies [fb4d240]
- Updated dependencies [65abaa0]
- Updated dependencies [65abaa0]
  - @oberoncms/core@0.19.0

## 0.9.7

### Patch Changes

- Updated dependencies [ad993d0]
- Updated dependencies [0e72818]
- Updated dependencies [6e8ba23]
  - @oberoncms/core@0.18.1

## 0.9.6

### Patch Changes

- a73560b: Patch Vitest tag filtering so dynamic issue tags skip cleanly instead of failing
  repo-wide test runs.
- 48de893: Add the key value store contract slice and sqlite persistence path, including the sqlite
  KV table, adapter get/put support, shared adapter KV test scaffolding, development-plugin coverage
  via prebuild, and migration path resolution updates for database plugins.
- 36a3b7e: Add a package unit watch lane and tagged Vitest test workflow for focused AI and baseline
  unit-test slices.
- 237d393: Simplify local e2e publishing by using root recursive workspace publish to Verdaccio and
  removing extra setup complexity. Also remove package-level provenance defaults from publish
  configs so local recursive publish works in non-CI environments, while release provenance remains
  controlled by CI environment settings. Modernize GitHub Actions Node setup to use setup-node +
  Corepack pnpm caching, and run Verdaccio in `/opt/verdaccio` while keeping the create-oberon-app
  scaffold runtime in `/opt/coa`.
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

## 0.9.5

### Patch Changes

- @oberoncms/core@0.17.5

## 0.9.4

### Patch Changes

- @oberoncms/core@0.17.4

## 0.9.3

### Patch Changes

- 8265abe: Normalize package `repository.url` metadata to the canonical GitHub repository URL used
  in npm provenance validation.
- 4a4ab91: Standardize unit test scripts by introducing `test:unit` and making `test` call
  `test:unit`.
  - rename direct unit test command from `test` to `test:unit`
  - keep `test` as the entrypoint by delegating to `pnpm test:unit`
  - add root `test:unit` orchestration for consistent workspace-level unit-test invocation
  - preserve existing e2e-oriented test scripts

- Updated dependencies [fbad025]
- Updated dependencies [d383641]
- Updated dependencies [bcf3676]
- Updated dependencies [25706d7]
- Updated dependencies [8265abe]
- Updated dependencies [4a4ab91]
  - @oberoncms/core@0.17.3

## 0.9.2

### Patch Changes

- 35b86e7: Normalize package `repository.url` metadata to the canonical GitHub repository URL used
  in npm provenance validation.
- Updated dependencies [35b86e7]
  - @oberoncms/core@0.17.2

## 0.9.1

### Patch Changes

- 53f1409: Refresh workspace dependencies to latest available versions with pnpm recursive update.

  Notable upgrades requiring follow-up migration work:
  - `flydrive` to v2
  - `react-dropzone` to v15
  - `@vercel/postgres` remains deprecated upstream

  Stability pins retained:
  - `eslint`/`@eslint/js` pinned to v9 for plugin compatibility
  - `@types/node` pinned to `24.10.1` for current Node 24 usage

- d78a3de: Migrate package publishing to npm trusted publishing with GitHub OIDC.
  - update release workflow permissions for OIDC token exchange
  - remove static `NPM_TOKEN` usage from publish job
  - enable npm provenance in CI and package publish metadata

- Updated dependencies [53f1409]
- Updated dependencies [d78a3de]
  - @oberoncms/core@0.17.1

## 0.9.0

### Minor Changes

- 0c6f7a0: Bump minor package versions

### Patch Changes

- 62ead8b: chore: align Node runtime and CI to Node 24 with pnpm-managed versions
- 1a4ce67: Include root `*.config.ts` files in package TypeScript configs so config files are
  typechecked.

  Also update drizzle config typing to the current `drizzle-kit` `dialect` field to keep checks
  passing.

- 1dfe98b: Silence dotenv loading output in the core adapter and tidy the pgsql init script.
- d51da69: Split shared repo configs into dedicated internal packages and migrate all consumers:
  - add `@dev/eslint`, `@dev/typescript`, and `@dev/vite`
  - move workspace `eslint`, `tsconfig`, `tailwind`, and `vite` references to those packages
  - replace `@tohuhono/dev` with `@dev/scripts` and keep only the `odt` tooling export
  - modernize package `exports` maps with explicit `types`/`default` conditions
  - simplify `@dev/vite` to source export + typecheck-only workflow

- Updated dependencies [8774704]
- Updated dependencies [10e7219]
- Updated dependencies [62ead8b]
- Updated dependencies [0054a4f]
- Updated dependencies [a7653c1]
- Updated dependencies [0c6f7a0]
- Updated dependencies [38b6272]
- Updated dependencies [3fc23f9]
- Updated dependencies [1dfe98b]
- Updated dependencies [8b774a8]
- Updated dependencies [0c6f7a0]
- Updated dependencies [d51da69]
  - @oberoncms/core@0.17.0

## 0.8.1

### Patch Changes

- Updated dependencies [a75ba57]
  - @oberoncms/core@0.16.0

## 0.8.0

### Minor Changes

- bce6613: Bump dependencies

### Patch Changes

- 38a8da8: Bump dependencies for all packages
- Updated dependencies [38a8da8]
- Updated dependencies [bce6613]
  - @oberoncms/core@0.15.0

## 0.7.0

### Minor Changes

- 22dd6fe: Bump @measured/puck to 16.2

### Patch Changes

- Updated dependencies [22dd6fe]
  - @oberoncms/core@0.14.0

## 0.6.2

### Patch Changes

- f81809b: Bump dependancies
- a49cf41: Bump dependancies
- Updated dependencies [93ecf7f]
- Updated dependencies [f81809b]
- Updated dependencies [a49cf41]
  - @oberoncms/core@0.13.1

## 0.6.1

### Patch Changes

- 1219464: fix tsx prebuild
- Updated dependencies [9bb8cb7]
- Updated dependencies [8b62b9d]
- Updated dependencies [b6d32fa]
  - @oberoncms/core@0.13.0

## 0.6.0

### Minor Changes

- a8d2554: BREAKING CHANGE Removed initActions Removed initAdapter initOberon now returns an object
  with the intitialised adapter and handlers Clarified types - OberonActions is now OberonAdapter

### Patch Changes

- Updated dependencies [a8d2554]
- Updated dependencies [a8d2554]
  - @oberoncms/core@0.12.0

## 0.5.1

### Patch Changes

- a2d1a58: Update documentation
- Updated dependencies [a2d1a58]
  - @oberoncms/core@0.11.1

## 0.5.0

### Minor Changes

- 19e0f04: Move signOut to adapter
- 85f2f55: Create a development plugin

### Patch Changes

- 19e0f04: Move demo into documentation
- Updated dependencies [d233d9a]
- Updated dependencies [19e0f04]
- Updated dependencies [19e0f04]
- Updated dependencies [85f2f55]
- Updated dependencies [634cc82]
  - @oberoncms/core@0.11.0

## 0.4.5

### Patch Changes

- e28293f: Fix create-oberon-app with development fallbacks
- 01fde22: Move development fallback to wrappers Move local sqlite to separate plugin
- e8c2c24: Fix dynamically load client after initialisation
- Updated dependencies [e28293f]
- Updated dependencies [01fde22]
  - @oberoncms/core@0.10.4

## 0.4.4

### Patch Changes

- Updated dependencies [2aebcf6]
  - @oberoncms/core@0.10.3

## 0.4.3

### Patch Changes

- eae0eab: Fix create-oberon-app not installing plugin dependencies

## 0.4.2

### Patch Changes

- Updated dependencies [b8ed573]
  - @oberoncms/core@0.10.2

## 0.4.1

### Patch Changes

- 9ce4e84: Improve plugin initialisation
- 9ce4e84: Improve developer tooling
- Updated dependencies [9ce4e84]
  - @oberoncms/core@0.10.1

## 0.4.0

### Minor Changes

- 982a202: Moved initialisation for plugins into adapter prebuild function

### Patch Changes

- 982a202: fix turbo build filter
- 982a202: Fix build command
- 982a202: Fix dist not included in published packages
- Updated dependencies [982a202]
- Updated dependencies [982a202]
- Updated dependencies [982a202]
- Updated dependencies [982a202]
  - @oberoncms/core@0.10.0

## 0.3.3

### Patch Changes

- d2ece32: fix turbo build filter
- d2ece32: Fix build command
- d2ece32: Fix dist not included in published packages
- Updated dependencies [d2ece32]
- Updated dependencies [d2ece32]
- Updated dependencies [d2ece32]
  - @oberoncms/core@0.9.3

## 0.3.2

### Patch Changes

- f218952: Fix build command
- f218952: Fix dist not included in published packages
- Updated dependencies [f218952]
- Updated dependencies [f218952]
  - @oberoncms/core@0.9.2

## 0.3.1

### Patch Changes

- d6e52e0: Fix dist not included in published packages
- Updated dependencies [d6e52e0]
  - @oberoncms/core@0.9.1

## 0.3.0

### Minor Changes

- 693824e: Moved packages and added create-oberon-app

### Patch Changes

- Updated dependencies [693824e]
  - @oberoncms/core@0.9.0

## 0.2.0

### Minor Changes

- 4767eb7: Moved plugins and renamed packages
- d13cecf: Change all adapters to be plugins

### Patch Changes

- Updated dependencies [4767eb7]
- Updated dependencies [d13cecf]
- Updated dependencies [e1761a0]
  - @oberoncms/core@0.8.0

## 0.1.0

### Minor Changes

- 4cd4aaa: New Postgresql Adapter
