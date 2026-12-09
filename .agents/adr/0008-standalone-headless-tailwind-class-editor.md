# Keep `@tohuhono/tailwind-class-editor` as a standalone framework-agnostic package

`@tohuhono/tailwind-class-editor` remains a standalone workspace package separate from
`@tohuhono/ui`, with zero React dependencies. It exposes a subscribable headless controller
(`createClassNameEditor`) and standalone canonical formatter (`formatClassName`), while
`@tohuhono/ui/tailwind-class-editor` owns the thin React binding and presentation.

Keeping the headless engine in its own framework-agnostic package lets non-React UI adapters,
scripts, and other consumers reuse the parser, rule catalog, autocomplete, and canonical Tailwind v4
sorting without pulling in `@tohuhono/ui` or React.

## Considered options

- Fold the headless engine into a private directory inside `@tohuhono/ui`. This removes one package
  seam while `@tohuhono/ui` is the only consumer, but blocks direct reuse of the headless engine
  outside `@tohuhono/ui` and React.
- Keep a React hook (`useClassNameEditor`) inside `@tohuhono/tailwind-class-editor`. This forces a
  React peer dependency onto the headless package and splits interactive state across two packages.
