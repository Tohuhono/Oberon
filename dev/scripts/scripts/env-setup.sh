#!/usr/bin/env bash
set -euo pipefail

export PNPM_HOME="$HOME/.local/share/pnpm"
mkdir -p "$PNPM_HOME/bin"

PNPM_VERSION=$(node -p "require('./package.json').packageManager.replace(/^pnpm@/, '')")
if [ ! -x "$PNPM_HOME/pnpm" ] || [ "$("$PNPM_HOME/pnpm" -v 2>/dev/null || true)" != "$PNPM_VERSION" ]; then
  curl -fsSL "https://github.com/pnpm/pnpm/releases/download/v${PNPM_VERSION}/pnpm-linux-x64.tar.gz" | tar -xz -C "$PNPM_HOME"
fi

export PATH="$PNPM_HOME:$PNPM_HOME/bin:$PATH"

NODE_VERSION=$(sed -n 's/^nodeVersion:[[:space:]]*"\?\([^"]*\)"\?$/\1/p' pnpm-workspace.yaml)
if [ -n "$NODE_VERSION" ] && [ "$(node -v 2>/dev/null || true)" != "v${NODE_VERSION}" ]; then
  pnpm runtime set node "$NODE_VERSION" -g
fi

sed -i '/case \$- in/,/esac/d' "$HOME/.bashrc" 2>/dev/null || true
grep -qxF 'export PNPM_HOME="$HOME/.local/share/pnpm"' "$HOME/.bashrc" 2>/dev/null || echo 'export PNPM_HOME="$HOME/.local/share/pnpm"' >> "$HOME/.bashrc"
grep -qxF 'export PATH="$PNPM_HOME:$PNPM_HOME/bin:$PATH"' "$HOME/.bashrc" 2>/dev/null || echo 'export PATH="$PNPM_HOME:$PNPM_HOME/bin:$PATH"' >> "$HOME/.bashrc"

pnpm install --frozen-lockfile

DEBIAN_FRONTEND=noninteractive pnpm test:install --with-deps
if [ -n "${PLAYWRIGHT_BROWSERS_PATH:-}" ] && [ ! -e "$HOME/.cache/ms-playwright" ]; then
  mkdir -p "$HOME/.cache"
  ln -s "$PLAYWRIGHT_BROWSERS_PATH" "$HOME/.cache/ms-playwright"
fi

if ! command -v podman >/dev/null 2>&1 || ! command -v crun >/dev/null 2>&1; then
  sudo apt-get update -qq
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq podman crun
fi

if [ ! -f "$HOME/.config/containers/containers.conf" ]; then
  mkdir -p "$HOME/.config/containers"
  cat <<'EOF' > "$HOME/.config/containers/containers.conf"
[containers]
cgroups = "disabled"

[engine]
cgroup_manager = "cgroupfs"
events_logger = "file"
runtime = "crun"
EOF
fi

COA_TEST_DIR="packages/create-oberon-app/test"
PODMAN_ARGS=(--storage-opt ignore_chown_errors=true)

podman "${PODMAN_ARGS[@]}" build --quiet --tag oberon-coa-app:local --file "$COA_TEST_DIR/app.Containerfile" "$COA_TEST_DIR"
podman "${PODMAN_ARGS[@]}" build --quiet --tag oberon-coa-verdaccio:local --file "$COA_TEST_DIR/verdaccio.Containerfile" "$COA_TEST_DIR"
