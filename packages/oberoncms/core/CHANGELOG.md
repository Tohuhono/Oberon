# @oberoncms/core

## 0.22.0

### Minor Changes

- 176aea3: Use one CMS Handler and TanStack Query in Next.js and TanStack Start. Retry reads after a
  saved change and keep the Editor document during refresh.

  Breaking. Remove host action bindings and the provider action props. Follow the one-time migration
  in the Configuration guide. Use resource methods such as `useOberonActions().pages.list()`. Server
  actions return values directly and throw errors. Await Image creation before selection.

- 22dcfae: Consolidate Runtime composition, plugin initialisation, fallback stubs, and component
  data transforms into `runtime.ts`, and align `OberonAdapter["addComponent"]` to stamp `updatedAt`
  during Runtime composition.
- 6cf3e45: Consolidate Shared component Instance rendering and Exposed prop handling inside
  `@oberoncms/core`, export `isExposedPropKey`, and use it in `@oberoncms/plugin-tailwind` when
  collecting Exposed prop styles.
- 9caa019: Add Undo and Redo buttons to the Page editor. Each button is available when there is a
  change to undo or redo.
- 165cc32: Add `oberonRichText()` with inline editing, opt-in Tiptap JSON output, and an optional
  page-aware Oberon link picker; support overridable `fieldTransforms` on `OberonClientConfig` with
  an RSC-safe `@tiptap/static-renderer` default `richtext` transform rendering links through
  `@tohuhono/ui/link`; upgrade the default `Text` component; and scaffold the Puck JSON patch for
  `pnpm` (with HTML fallback for `npm`/`yarn`) in `create-oberon-app`.
- 61b8438: Store Pages as Component records of type `page`. Migrate existing Pages with their paths,
  Puck data, and publication metadata.

  Breaking. Replace Page-specific Adapter capabilities, actions, and schemas with Component
  operations. Update custom Plugins and action transports to use the new operations. `getComponent`
  reads a record by key, and `listComponents` lists metadata by type. Use `updateComponent` in
  Plugins and `publishComponent` in action transports. Use `componentTag` for Component cache tags.

- 4981f75: Use Component permissions for CMS content and Revisions, and Release permissions for
  Releases and their previews. Keep Page permissions for public Page lookup and path renames.
  Plugins that override hasPermission must grant components and releases separately.
- 83508f0: Supply `LinkContext` and `ImageContext` to published Pages rendered through
  `initOberon`'s `Render` component via plugin-contributed `renderProvider` wrappers, matching CMS
  Preview behavior across Next.js and TanStack Start.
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
- 94082c5: Add the headless `@tohuhono/tailwind-class-editor` engine, the
  `@tohuhono/ui/tailwind-class-editor` component, and the lazy-loaded `tailwindClassField` Puck
  custom field in `@oberoncms/core`, wired into `@tohuhono/puck-blocks` (`Container`, `Prose`, and
  `Text`).

### Patch Changes

- 4263162: Seed an `/example` page during initial bootstrap and add an accessible `OTP Token` label
  to the login OTP input.
- 949f2a8: Remove QueryStatus, report CMS query failures with toasts, and colocate TanStack Query
  hooks and loading spinners with the components that consume the data.
- 515a5e0: Extract the shared Puck editor workspace layout, defer editor mounting until browser
  drafts are ready, and clear local Page drafts after publication or Page deletion.
- a12a991: Allow `listComponents` to omit its Component type filter, parse `getComponent` rows with
  `ComponentRecordSchema`, and reject `updateComponent` key conflicts with a different Component
  type.
- a9f10da: Keep inline text editors mounted and focused across keystrokes inside Puck component
  slots.
- aa5944a: Update published packages to the latest dependency versions.
- a0c6431: Load only paths and Component keys in Pages. Copy the latest saved Revision even when
  another editor saved it after you opened Pages.
- 7bd001a: Load and create Pages through the CMS Handler in both Starter apps. Keep rejected paths
  in the form and let editors retry a failed refresh after a successful save.
- 0d5f7b8: Reorganize Shared component modules under `components/shared-components/` and
  `components/editor/`, and decompose their hooks, dialogs, panels, and instance renderer for
  clearer composition.
- 1ed8a0b: Choose the Release preview destination on the server when an editor opens Preview.
- 3989a8f: Simplify the Pages, Library, and Releases views into compact grids with inline Page path
  rename, move Revision history into the editor sidebar, auto-prune orphaned Custom component
  exposures, and update UI copy to use Custom component and Library.
- 123cf94: Use the standard CMS layout for the Shared components Library, with a compact table for
  names, publication status, dates, and actions. Remove the promotional copy, search, and reference
  counts. Update the Shared components browser tests to use the table rows.
- 48e3a22: Apply stricter lint rules, remove variable shadowing, and keep editor, calendar, and
  chart component identities stable.
- ad9784e: Update package dependencies, enable Vite library build sourcemaps, and filter out limited
  toasts in `Toaster`.
- Updated dependencies [176aea3]
- Updated dependencies [57c8972]
- Updated dependencies [aa5944a]
- Updated dependencies [733bb65]
- Updated dependencies [762b086]
- Updated dependencies [94082c5]
- Updated dependencies [48e3a22]
- Updated dependencies [ad9784e]
  - @tohuhono/ui@0.19.0
  - @tohuhono/utils@0.16.3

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
- 1037113: Move REST route projection from core into the Next.js and TanStack Framework
  integrations. Each integration now exports a native `createRestHandler(adapter)` factory, while
  the Adapter retains the framework-neutral Plugin HTTP dispatch capability.
- cac4747: Render editable Pages in the TanStack Playground through Oberon's React server component.
  Serve editable Pages at request time instead of generating immutable prerendered files.

  Add `resolvePath` to the action handler to check Page permissions and resolve missing Pages before
  rendering. Include it in the server action contract and reuse the existing app actions in public
  routes. Change `Render` to accept only `data` and `config`. Use static imports in the TanStack
  public route.

  Keep Page creation, copying, and deletion pending until the mutation and route refresh finish.

  Use Better Auth's official TanStack Start cookie integration instead of a custom cookie bridge.

  Add shared browser regressions for publishing the existing homepage, deleting and recreating
  Pages, slow Page creation, and rendering without JavaScript.

### Patch Changes

- 67b584a: Use `BASE_URL` before `VERCEL_URL` for the auth base URL and pass the configured URL to
  deployed servers.

  Configure production deployment jobs with their production domains, align Newground login tests
  with `BASE_URL`, and document auth URL configuration.

- 4d7244e: Refresh dependencies and tooling, adapt login and UI components to updated APIs, and
  preserve documentation routing and build compatibility.
- e146b23: Replace deprecated Zod APIs while preserving email validation, installer feedback, and
  arbitrary Page data fields.

  Refresh direct dependencies to their latest releases.

  Clean up seeded Pages and Users after failures. Make explicit development database resets
  invalidate bootstrap and dependent build caches without changing normal bootstrap behavior or
  shared workflow cache keys.

- 2b4526a: Share a self-hosted Noto Sans utility across Oberon apps so production builds do not
  require Google Fonts network access.
- e4553af: Export `pageTag` from core to create stable Page cache tags.

  Hash Tailwind stylesheets from their CSS content and retain previous stylesheet URLs for cached
  Pages.

  Revalidate the affected Next.js Page's public, editor, and preview paths after creation,
  publication, and deletion without expiring unrelated Page reads.

- Updated dependencies [4d7244e]
- Updated dependencies [e146b23]
- Updated dependencies [2b4526a]
  - @tohuhono/ui@0.18.0
  - @tohuhono/utils@0.16.2

## 0.20.0

### Minor Changes

- 4b794ca: Moved nextjs caching into the new nextjs plugin
- 7e48e64: Remove Next.js from `@oberoncms/core`. The Next.js integration now provides the
  Next-specific server and client framework capabilities, while shared UI Link and Image providers
  keep core rendering framework-neutral. Updated the Next recipe and create-oberon-app wiring for
  the new runtime shape, and moved handler boundaries to standard `Request` types where needed.

### Patch Changes

- 2f7a0c2: Run app E2E tests against production builds with deterministic seeded SQLite state, load
  shared and local environment files consistently, keep credentials out of committed app defaults,
  normalize framework query parameters, and make shared CMS persistence assertions resilient.
- 2f7a0c2: Resolve Better Auth URLs from Vercel deployment hostnames while preserving explicit
  production and local development overrides.
- 929bc33: Moved from prettier and eslint to oxc
- 5ff8413: Adds support for multiple recipes in create-oberon-app
- Updated dependencies [4b794ca]
- Updated dependencies [7e48e64]
- Updated dependencies [929bc33]
- Updated dependencies [5ff8413]
  - @tohuhono/ui@0.17.0
  - @tohuhono/utils@0.16.1

## 0.19.1

### Patch Changes

- Updated dependencies [e324ad3]
  - @tohuhono/utils@0.16.0
  - @tohuhono/ui@0.16.0

## 0.19.0

### Minor Changes

- 1858e24: Fix mocked better auth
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

- 65abaa0: Refactor ui component and tailwind exports
- 65abaa0: Change tailwind linting

### Patch Changes

- 65abaa0: Fix conflicting prettier and eslint commands
- fb4d240: Remove remaining Auth.js/NextAuth coupling from core and database plugins, standardize
  user-table methods under auth adapters for sqlite and pgsql, and align docs with the current auth
  model, including reducing auth user schemas to active columns only.
- Updated dependencies [20820f4]
- Updated dependencies [65abaa0]
- Updated dependencies [65abaa0]
- Updated dependencies [65abaa0]
  - @tohuhono/ui@0.15.0
  - @tohuhono/utils@0.15.0

## 0.18.1

### Patch Changes

- ad993d0: Align CMS editor accessibility contracts and migrate Playwright CMS coverage to the
  shared test fixture layout, including playground-only className assertions.
- 0e72818: Add editor preview follow or override theme controls and migrate iframe mode sync to the
  editor iframe override path.
- 6e8ba23: Infer Oberon component render props from field definitions and adopt the helper in shared
  puck blocks.
- Updated dependencies [ad993d0]
- Updated dependencies [0e72818]
  - @tohuhono/ui@0.14.7
  - @tohuhono/utils@0.14.2

## 0.18.0

### Minor Changes

- 8109ea8: Add a dynamic Tailwind plugin, expose public plugin settings through the core adapter,
  and scaffold the Tailwind plugin into new apps.

### Patch Changes

- a73560b: Patch Vitest tag filtering so dynamic issue tags skip cleanly instead of failing
  repo-wide test runs.
- b654991: Implement issue #294 E2E auth lane workflow with shared Playwright auth helpers, add COA
  login/provenance lane coverage and UI test commands, and fix email callback/session handling
  required for deterministic UI sign-in completion.
- 8109ea8: Fix Tailwind compiler loading, seed the welcome block on initial pages, and make
  Playwright smoke report uploads rerun-safe.
- a4578f6: Respect gitignore during shared Playwright test discovery, simplify shared auth redirect
  handling, and align the create-oberon-app test container with the shared Playwright defaults used
  across the repo.
- a011a89: Separate generated Tailwind artifacts into `.oberon/tailwind`, move the development
  SQLite database into `.oberon/db`, align the recipe and scaffold test container with the new
  paths, and tighten shared Turbo and Vitest defaults for more stable local and CI runs.
- 28aa7e5: Add aria-labels to pages and users components for E2E testability; fix LocalDate
  hydration using useClientState; remove debug console logs from development and turso plugins; add
  useClientState hook to utils.
- 48de893: Add the key value store contract slice and sqlite persistence path, including the sqlite
  KV table, adapter get/put support, shared adapter KV test scaffolding, development-plugin coverage
  via prebuild, and migration path resolution updates for database plugins.
- aa5371a: Replace `usePuck` with `createUsePuck` and targeted selectors in the editor Header
  component to reduce unnecessary re-renders.
- 36a3b7e: Add a package unit watch lane and tagged Vitest test workflow for focused AI and baseline
  unit-test slices.
- 237d393: Simplify local e2e publishing by using root recursive workspace publish to Verdaccio and
  removing extra setup complexity. Also remove package-level provenance defaults from publish
  configs so local recursive publish works in non-CI environments, while release provenance remains
  controlled by CI environment settings. Modernize GitHub Actions Node setup to use setup-node +
  Corepack pnpm caching, and run Verdaccio in `/opt/verdaccio` while keeping the create-oberon-app
  scaffold runtime in `/opt/coa`.
- Updated dependencies [a73560b]
- Updated dependencies [237d393]
- Updated dependencies [28aa7e5]
- Updated dependencies [36a3b7e]
- Updated dependencies [237d393]
- Updated dependencies [37488ec]
  - @tohuhono/ui@0.14.6
  - @tohuhono/utils@0.14.1

## 0.17.5

### Patch Changes

- Updated dependencies [788c79c]
  - @tohuhono/ui@0.14.5

## 0.17.4

### Patch Changes

- @tohuhono/ui@0.14.4
- @tohuhono/utils@0.14.0

## 0.17.3

### Patch Changes

- fbad025: Add Vitest unit testing infrastructure
  - `@dev/vitest` shared package with `initTestConfig()` helper
  - `vitest.config.ts` + `test` script added to all packages and apps
  - `tsconfig.test.json` at root for standalone type-checking of test files
  - Relaxed ESLint rules for `*.test.ts` files (`no-explicit-any`, `no-non-null-assertion`, type
    assertions)
  - Replace Jest CI workflow with Vitest (`pnpm test`)
  - `agents/TESTING.md` documents testing strategy and scope
  - First test: `packages/oberoncms/core/src/adapter/transforms.test.ts` (9 tests)

- d383641: Fix broken async reduce in zone transformations by replacing local transformProps copy
  with upstream @puckeditor/core export. The local copy had a bug where spreading an unawaited
  Promise accumulator silently dropped all but the last zone's data during prop transforms.
- bcf3676: Fix unsafe permission dictionary access in hasPermission() that caused silent failures
  when actions are undefined for a role. The function now explicitly checks for undefined actions
  and returns false (deny permission) instead of allowing undefined comparisons.
- 25706d7: Add concurrency limit to migration transforms to prevent database connection pool
  exhaustion on large sites
- 8265abe: Normalize package `repository.url` metadata to the canonical GitHub repository URL used
  in npm provenance validation.
- 4a4ab91: Standardize unit test scripts by introducing `test:unit` and making `test` call
  `test:unit`.
  - rename direct unit test command from `test` to `test:unit`
  - keep `test` as the entrypoint by delegating to `pnpm test:unit`
  - add root `test:unit` orchestration for consistent workspace-level unit-test invocation
  - preserve existing e2e-oriented test scripts

- Updated dependencies [25706d7]
- Updated dependencies [8265abe]
- Updated dependencies [4a4ab91]
  - @tohuhono/utils@0.14.0
  - @tohuhono/ui@0.14.3

## 0.17.2

### Patch Changes

- 35b86e7: Normalize package `repository.url` metadata to the canonical GitHub repository URL used
  in npm provenance validation.
- Updated dependencies [35b86e7]
  - @tohuhono/ui@0.14.2
  - @tohuhono/utils@0.13.2

## 0.17.1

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
  - @tohuhono/ui@0.14.1
  - @tohuhono/utils@0.13.1

## 0.17.0

### Minor Changes

- 0c6f7a0: Bump minor package versions
- 0c6f7a0: Implement mock adapter

### Patch Changes

- 8774704: Add a monorepo assertion-safety lint rule and remove type assertion usage across non-UI
  packages.
  - Added `@typescript-eslint/consistent-type-assertions` to shared ESLint config to discourage
    `as`/angle-bracket assertions.
  - Replaced non-UI assertion sites with structural typing, runtime guards, and typed locals in
    core, sqlite, flydrive, puck-blocks, puck-rich-text, and create-oberon-app.
  - Kept behavior consistent while improving type correctness around server action unwrapping, JSON
    parsing, and runtime value narrowing.

- 10e7219: Migrate shared shadcn-based UI primitives from Radix component packages to Base UI.
  - Ported `avatar`, `button`, `checkbox`, `dialog`, `dropdown-menu`, `form`, `input-otp`, `label`,
    `navigation-menu`, `popover`, `radio-group`, `scroll-area`, `select`, `separator`, `switch`,
    `toast`, `tooltip`, and related integrations to Base UI while preserving local
    styling/structure.
  - Added compatibility shims for legacy `asChild` and `delayDuration` usage in existing consumers.
  - Updated UI package dependencies and applied a small core typing compatibility update for select
    change handlers.
  - Migrated the rich text toolbar dropdown menu internals from Radix to Base UI while preserving
    the existing local styling pattern.

- 62ead8b: chore: align Node runtime and CI to Node 24 with pnpm-managed versions
- 0054a4f: Cache `useLocalData` snapshots to prevent `useSyncExternalStore` warnings.
- a7653c1: Add package-level Tailwind source entrypoints and a published
  `@oberoncms/core/tailwind.css` entrypoint for app-level composition without optional package
  import failures.
- 38b6272: Fix Next.js error handling helpers and align storage adapters with updated driver
  contracts.
- 3fc23f9: Migrate Puck dependencies and imports from `@measured/puck` to `@puckeditor/core` and
  bump to the `0.21.x` line.

  Aligned CSS and import paths with the new package namespace and validated workspace check/build
  after migration.

- 1dfe98b: Silence dotenv loading output in the core adapter and tidy the pgsql init script.
- 8b774a8: Remove usage of autoprefixer from PostCSS configs and package devDependencies. Also
  includes related fixes:
  - Remove `autoprefixer` plugin entries from PostCSS configs in the playground, rich-text-demo and
    recipe-nextjs.
  - Remove `autoprefixer` devDependency entries from the affected packages.
  - ESLint flat-config fixes (avoid spreading plugin exports; add
    `settings.react.version = "detect"`).
  - Tailwind/PostCSS adjustments and replacement of unsupported `@apply border-border` with explicit
    `border-color` CSS.

  This is a small, non-breaking patch to clean up CSS build-time config and linter config.

- d51da69: Split shared repo configs into dedicated internal packages and migrate all consumers:
  - add `@dev/eslint`, `@dev/typescript`, and `@dev/vite`
  - move workspace `eslint`, `tsconfig`, `tailwind`, and `vite` references to those packages
  - replace `@tohuhono/dev` with `@dev/scripts` and keep only the `odt` tooling export
  - modernize package `exports` maps with explicit `types`/`default` conditions
  - simplify `@dev/vite` to source export + typecheck-only workflow

- Updated dependencies [10e7219]
- Updated dependencies [62ead8b]
- Updated dependencies [a7653c1]
- Updated dependencies [0c6f7a0]
- Updated dependencies [1daa573]
- Updated dependencies [40a22ae]
- Updated dependencies [8b774a8]
- Updated dependencies [d51da69]
- Updated dependencies [40a22ae]
  - @tohuhono/ui@0.14.0
  - @tohuhono/utils@0.13.0

## 0.16.0

### Minor Changes

- a75ba57: Fixed the actionbar selector to work with the new overlay in puck@18

## 0.15.0

### Minor Changes

- bce6613: Bump dependencies

### Patch Changes

- 38a8da8: Bump dependencies for all packages
- Updated dependencies [38a8da8]
- Updated dependencies [bce6613]
  - @tohuhono/utils@0.12.0
  - @tohuhono/ui@0.13.0

## 0.14.0

### Minor Changes

- 22dd6fe: Bump @measured/puck to 16.2

### Patch Changes

- Updated dependencies [22dd6fe]
  - @tohuhono/utils@0.11.0
  - @tohuhono/ui@0.12.0

## 0.13.1

### Patch Changes

- 93ecf7f: More example components
- f81809b: Bump dependancies
- a49cf41: Bump dependancies
- Updated dependencies [f81809b]
- Updated dependencies [a49cf41]
  - @tohuhono/utils@0.10.1
  - @tohuhono/ui@0.11.2

## 0.13.0

### Minor Changes

- 9bb8cb7: Move all handlers to single api handler endpoint under cms

### Patch Changes

- 8b62b9d: Bump sample components to remove local image dependency
- b6d32fa: Move sample components into monorepo
- Updated dependencies [8b62b9d]
- Updated dependencies [b6d32fa]
  - @tohuhono/ui@0.11.1
  - @tohuhono/utils@0.10.0

## 0.12.0

### Minor Changes

- a8d2554: BREAKING CHANGE Removed initActions Removed initAdapter initOberon now returns an object
  with the intitialised adapter and handlers Clarified types - OberonActions is now OberonAdapter
- a8d2554: BREAKING CHANGE move all auth including login to Oberon Client

### Patch Changes

- Updated dependencies [a8d2554]
- Updated dependencies [a8d2554]
- Updated dependencies [f7f5adb]
  - @tohuhono/utils@0.10.0
  - @tohuhono/ui@0.11.0

## 0.11.1

### Patch Changes

- a2d1a58: Update documentation
- Updated dependencies [a2d1a58]
  - @tohuhono/utils@0.9.1
  - @tohuhono/ui@0.10.1

## 0.11.0

### Minor Changes

- d233d9a: Wrap server actions to retain error messages in production Add Toaster component to
  surface action errors
- 19e0f04: Move signOut to adapter
- 85f2f55: Create a development plugin

### Patch Changes

- 19e0f04: Move demo into documentation
- 634cc82: Improve error handling to support redirects
- Updated dependencies [d233d9a]
  - @tohuhono/utils@0.9.0
  - @tohuhono/ui@0.10.0

## 0.10.4

### Patch Changes

- e28293f: Fix create-oberon-app with development fallbacks
- 01fde22: Move development fallback to wrappers Move local sqlite to separate plugin

## 0.10.3

### Patch Changes

- 2aebcf6: Add welcome page during database initialisation

## 0.10.2

### Patch Changes

- b8ed573: Reorder type definitions for readability

## 0.10.1

### Patch Changes

- 9ce4e84: Improve developer tooling
- Updated dependencies [9ce4e84]
  - @tohuhono/utils@0.8.1
  - @tohuhono/ui@0.9.1

## 0.10.0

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
  - @tohuhono/utils@0.8.0
  - @tohuhono/ui@0.9.0

## 0.9.3

### Patch Changes

- d2ece32: fix turbo build filter
- d2ece32: Fix build command
- d2ece32: Fix dist not included in published packages
- Updated dependencies [d2ece32]
- Updated dependencies [d2ece32]
- Updated dependencies [d2ece32]
  - @tohuhono/utils@0.7.3
  - @tohuhono/ui@0.8.3

## 0.9.2

### Patch Changes

- f218952: Fix build command
- f218952: Fix dist not included in published packages
- Updated dependencies [f218952]
- Updated dependencies [f218952]
  - @tohuhono/utils@0.7.2
  - @tohuhono/ui@0.8.2

## 0.9.1

### Patch Changes

- d6e52e0: Fix dist not included in published packages
- Updated dependencies [d6e52e0]
  - @tohuhono/utils@0.7.1
  - @tohuhono/ui@0.8.1

## 0.9.0

### Minor Changes

- 693824e: Moved packages and added create-oberon-app

### Patch Changes

- Updated dependencies [693824e]
  - @tohuhono/utils@0.7.0
  - @tohuhono/ui@0.8.0

## 0.8.0

### Minor Changes

- 4767eb7: Moved plugins and renamed packages
- d13cecf: Change all adapters to be plugins
- e1761a0: Removed database adapters and implemented as plugins instead. Improved plugin system to
  better support database and other chaining plugins. Implemented auth as plugins.

### Patch Changes

- Updated dependencies [4767eb7]
- Updated dependencies [d13cecf]
  - @tohuhono/ui@0.7.0
  - @tohuhono/utils@0.6.0

## 0.7.0

### Minor Changes

- 26d9c91: Updated adapter-vercel-postgres for site config and version support
- 26d9c91: Added site manager page and page data migration functionality
- 26d9c91: BREAKING CHANGE changed sqlite columns storing json data to use new mode

### Patch Changes

- Updated dependencies [26d9c91]
- Updated dependencies [26d9c91]
  - @tohuhono/utils@0.5.0
  - @tohuhono/ui@0.6.0

## 0.6.0

### Minor Changes

- c6960f3: Implement Adapter Plugins Refactor OberonProvider Add cleanup for uploadthing image
  removal
- 2deb902: Added updatedAt and updatedBy to images Resolved uploadingthing type declaration error
- eae691f: CAUTION BREAKING CHANGE databases created before this patch will need to be manually
  updated added updatedAt and updatedBy cloumns reset the drizzle database migrations
- 4e6430b: Reverted to relative imports because typescript team refuses to transpile declaration
  files

### Patch Changes

- c6960f3: Fixing adapter plugin
- a5e6827: Publish button feedback
- 25bb5bf: Bump packages, improve View Page validation
- Updated dependencies [c6960f3]
- Updated dependencies [2deb902]
- Updated dependencies [4e6430b]
- Updated dependencies [a5e6827]
- Updated dependencies [25bb5bf]
  - @tohuhono/ui@0.5.0
  - @tohuhono/utils@0.4.0

## 0.5.1

### Patch Changes

- fcff95c: Bump nextauth version
  - @tohuhono/ui@0.4.0
  - @tohuhono/utils@0.3.0

## 0.5.0

### Minor Changes

- eec8abb: Move auth to core

### Patch Changes

- d251149: Removed components package
- Updated dependencies [eec8abb]
  - @tohuhono/utils@0.3.0
  - @tohuhono/ui@0.4.0

## 0.4.1

### Patch Changes

- 7e7aa38: Fix dependencies and server loading of rich-text
- Updated dependencies [7e7aa38]
  - @tohuhono/utils@0.2.1
  - @tohuhono/ui@0.3.1

## 0.4.0

### Minor Changes

- d4f6a5b: Publish dependant packages

### Patch Changes

- Updated dependencies [d4f6a5b]
  - @tohuhono/utils@0.2.0
  - @tohuhono/ui@0.3.0

## 0.3.0

### Minor Changes

- dd9dc69: Implement optimistic pages
- 39b03d3: Optimistically update the ui for oberon users
- 5a0a961: Update theme Propogate theme to preview iframe Correctly invalidate server side cache on
  page mutate Add createPage oberon action Add example dashboard to recipe (maybe remvoe later?)
- e10807b: Impliment role based authorization

### Patch Changes

- Updated dependencies [39b03d3]
- Updated dependencies [5a0a961]
  - @oberon/ui@0.2.0
  - @oberon/utils@0.1.0

## 0.2.0

### Minor Changes

- 63a21a9: Implemented Uploadthing Image Component. Next -> 14.2. Fixed turbo dev to correctly build
  dependencies. Changed from assets to images - this is a breaking change for oberon adapaters.
  Fixed dynamic tailwind to target preview iframe.

### Patch Changes

- Updated dependencies [63a21a9]
  - @oberon/utils@0.1.0
  - @oberon/ui@0.1.0

## 0.1.0

### Minor Changes

- a38fe03: Initial publish
