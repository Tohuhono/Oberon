# Git checkout

Use the main checkout by default. Create or use a separate Git worktree only when the user
explicitly asks for one.

Create worktrees outside the repo root at `/tmp/oberon-worktrees/<name>` (not in `.tmp/`). Remove
temporary worktrees with `git worktree remove` when finished.
