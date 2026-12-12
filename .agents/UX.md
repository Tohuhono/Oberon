# UX and UI

Rules for OberonCMS admin and editor views (`@oberoncms/core`) and the shared component library
(`@tohuhono/ui`).

## Package boundaries

- Put generic, reusable UI primitives, icons, and theme tokens in `@tohuhono/ui`.
- Primitive should be generated from shadcn using the appropriate tooling before customisation
- Keep `@tohuhono/ui` CMS-agnostic and backwards-compatible; external consumers outside this
  monorepo depend on it as a shared component library and base style.

## Styling and theming

- Style components with semantic CSS tokens from `@tohuhono/ui` (for example, `bg-card`,
  `text-muted-foreground`, `border-border`, `bg-sidebar-*`) so host apps can theme cleanly. Use
  semantic tokens instead of raw Tailwind color scales or hardcoded color values.
- Changing tokens requires consulation

## Feedback and copy

- Disable triggers or mark affected items pending immediately during async actions to prevent
  duplicate submissions.
- Show inline errors with `role="alert"` inside forms and dialogs. Use toasts for non-blocking
  toolbar and background action outcomes.
- Write concise, active-voice UI copy using [CONTEXT.md](CONTEXT.md) terms. Use "Custom component"
  and "Library" in UI text, with "Edit" in Library rows and "Edit component" in the
  selected-instance panel.
- Write empty states that explain what is missing and offer the primary action.

## Accessibility and verification

Verification follows two tiers so `@tohuhono/ui` keeps a strict org-wide bar while `@oberoncms/core`
relies on `@tohuhono/ui` primitives to carry theming, keyboard behavior, and contrast.

### `@tohuhono/ui` changes

- Confirm full keyboard navigation, visible focus rings, and accessible names on all interactive
  controls.
- Confirm WCAG AA contrast in both light and dark modes.

### `@oberoncms/core` changes

- Rely on `@tohuhono/ui` primitives for theming, keyboard behavior, and contrast.
- Add accessible names (`aria-label` or `sr-only`) to icon-only controls, connect form labels, and
  render errors with `role="alert"`.

## Local preview and inspection

- Iterate in the Next.js Playground by running `pnpm dev:oberon` from the repository root
  (`http://localhost:3210`; CMS at `/cms`). Turbo watches workspace packages (`@tohuhono/ui`,
  `@oberoncms/core`) alongside the Playground.
- Sign in at `/cms/login` with the `MASTER_EMAIL` configured in `apps/playground/.env.local`. In
  development, the 6-digit OTP and direct `/cms/login?email=...&token=...` URL print to the
  `pnpm dev:oberon` server log (`sendVerificationRequest not sent in development`).
- Inspect live UI, computed styles, accessibility, and console errors with Chrome DevTools and the
  browser subagent. Exchange targeted feedback directly in chat (selectors from Chrome DevTools or
  screenshots); do not add third-party UI annotation overlays to the repository.
