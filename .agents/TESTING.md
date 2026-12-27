# Agent testing guidance

Use the public [contributor guide](../README.md#testing) for test commands and tools. Run lifecycle
commands from the repository root. Do not reconstruct package-level task graphs.

## Completion gate

- Run `pnpm validate` before declaring code or documentation complete or ready for review.
- Run `pnpm format` from the root without filters.
- Use existing root scripts for reproduction. Do not invoke runners directly or add manual package
  filters.
- If no root script covers the need, ask before adding or changing a script.
- Do not run `pnpm build` or `pnpm start` as a substitute for validation.
- Do not rerun a failing or flaky test to get a pass. Find the root cause in the code or test and
  fix it.

## Test scope

Choose the boundary that matches the guarantee:

- **Pure unit tests**: framework-neutral logic, pure transforms, schema/type inference, and static
  dependency boundaries.
- **Public contract tests**: documented Plugin and Adapter contracts (precedence, middleware order,
  lazy Handler init, KV/Site persistence, bootstrap reconciliation, error handling) exercised
  through public interfaces and `@oberoncms/testing` fixtures.
- **Built-app E2E tests**: user-visible behavior across generated Starter apps (`create-oberon-app`
  Next.js and TanStack) for core CMS workflows, and the built Playground for Playground-only
  features, plugins not in Recipes, and UI-only checks.
- Do not export private helpers only for testing.
- Do not mock framework behavior or private call sequences to make an E2E workflow a unit test.
- Do not test library declarations, trivial re-exports, or type-only code.

Use `@oberoncms/testing` fixtures for adapter and plugin tests:

- `createAdapterTests(...)` for shared contract coverage.
- `createAdapterTest(test)` or `createPluginTest(test)` for additional cases.
- `createSqliteAdapterFactory(...)` when a disposable database is required.

## Unit tags

Prefer suite-level Vitest tags. Use `baseline` for existing tests, `ai` for agent-authored tests,
and `slow` for expensive tests. Add a task tag such as `issue-308` when useful. Tagged suites use
`initTestConfig()` from `@dev/vitest/config`. Keep provenance explicit in mixed files.

## Browser coverage

Shared CMS tests live in `dev/playwright/test/cms/`. Shared projects live in
`dev/playwright/projects.ts`; app configs select projects and server settings. Keep app-specific
configuration in those app configs.

Core cross-framework CMS tests (`@cms`, `@login`) run against both generated Starter apps in
`create-oberon-app` (Next.js and TanStack). The Playground (`apps/playground`) runs `@playground`
and `@smoke` tests. Tag tests `@playground` when they cover Playground-only features, plugins not in
Recipes, or framework-neutral UI-only behavior that does not need cross-framework execution. Use
`@smoke` when the test must also run against deployed sites in CI; keep all deployed smoke tests
running in E2E as well, and deduplicate in the focused CMS tests rather than reducing smoke
coverage.

Test user-visible results. Publishing and Page lifecycle regressions belong in the existing shared
CMS projects. Assert content and HTTP status, not framework cache headers, cache hit states, or
storage keys.

Preserve the Turbo-managed build and database lifecycle: built-app tests use the database prepared
by `prebuild`. Do not reset the database, provision a competing database, or rerun Bootstrap inside
browser fixtures. Use unique test record names and separate browser contexts where needed, and clean
up only records and contexts owned by the test.

- `@auth`: login setup.
- `@cms`: authenticated CMS behavior (runs on `create-oberon-app` Starter apps).
- `@login`: unauthenticated sign-in behavior (runs on `create-oberon-app` Starter apps).
- `@playground`: Playground-only features, extra plugins, or UI-only checks (runs on Playground).
- `@tdd`: CMS red/green coverage included by the authenticated project.
- `@smoke`: smoke coverage for both local E2E and deployed sites in CI.

Use the root e2e command for the full app coverage. Do not pass a feature-only `--grep` to that
command: apps without matching tests can fail with "No tests found". The root `test:tdd` script
currently has no matching Playground package script, so it does not run the browser tests. Request a
root workflow change before relying on it.
