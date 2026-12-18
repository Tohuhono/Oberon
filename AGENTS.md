This is the OberonCMS monorepo for the CMS core, plugins, documentation, website and
create-oberon-app script

# Constraints

- CRITICAL: Read [CODESTYLE](.agents/CODESTYLE.md) before any edits.
- CRITICAL: Lint, Typecheck, Build and test always use `pnpm validate` it is dependency checked, and
  optimally cached, unless explicitly overridden.
- CRITICAL: Format always use `pnpm format` from root to format files. Do not filter, just run on
  all.

- Git checkout: read [checkout rules](.agents/WORKFLOW.md) before choosing where to work.
- Run all lifecycle commands from repo root
- Use canonical root `pnpm` scripts below rather than reconstructing task graphs manually.
- If the existing root scripts do not cover your lifecycle need, stop and ask to add or update a
  root script instead of working around it with package-local scripts, or ad-hoc filtered commands
- Avoid filtering, changing directory, or otherwise targeting specific packages (--filter, --dir)
  manually
- Document durable repo guidance in `.agents/` rather than agent memory
- Local SQLite development databases are transient; use them for development, testing safely reset
  with `pnpm clean:db`
- Temporary files stay in the repo, use `.tmp/`
- Use simplified english ASD-STE100 plus ubiquitous language with active voice

# Potential Follow-up docs

- [coding style rules and guidelines](.agents/CODESTYLE.md)
- [UX and UI rules for CMS views and @tohuhono/ui](.agents/UX.md)
- [testing strategy and scope](.agents/TESTING.md)
- [architecture references](.agents/ARCHITECTURE.md)
- [git and github metadata](.agents/METADATA.md)
- [Ubiquitous Language and glossary of terms](.agents/CONTEXT.md)
- [Puck API questions or source changes](https://puckeditor.com/docs)
- [ASD-STE100](https://www.asd-ste100.org/)

## Agent skills

- **Issues and specs**: Use `gh` CLI and [ISSUES.md](.agents/ISSUES.md) for issue operations,
  triage, and labels.
- **Glossary and ADRs**: Map skill references for `GLOSSARY.md` to [CONTEXT.md](.agents/CONTEXT.md)
  (update in place) and `docs/adr/` to `.agents/adr/`.
- **Testing**: Read [TESTING.md](.agents/TESTING.md) before choosing test scope, fixtures, tags, or
  commands.
