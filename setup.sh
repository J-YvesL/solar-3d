#!/usr/bin/env bash
set -euo pipefail

NVM_VERSION="v0.40.3"
# SHA-256 of that tag's install.sh: change both together.
NVM_INSTALL_SHA256="2d8359a64a3cb07c02389ad88ceecd43f2fa469c06104f92f98df5b6f315275f"
NODE_VERSION="24"
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

ok()   { echo -e "${GREEN}[ok]${NC} $1"; }
warn() { echo -e "${YELLOW}[..] $1${NC}"; }
fail() { echo -e "${RED}[!!] $1${NC}"; }

# sha256sum is not on every macOS, shasum is.
sha256() {
  if command -v sha256sum &>/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1
}

# Asked from /: inside the project, pnpm switches to the pinned version by itself.
pnpm_version() { (cd / && COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm --version) 2>/dev/null || echo "unknown"; }

# ── nvm ──────────────────────────────────────────────────────────────────────

NVM_DIR="${NVM_DIR:-$HOME/.nvm}"

if [ -s "$NVM_DIR/nvm.sh" ]; then
  ok "nvm already installed"
else
  warn "nvm not found — installing $NVM_VERSION..."
  NVM_INSTALLER=$(mktemp)
  trap 'rm -f "$NVM_INSTALLER"' EXIT
  curl -fsSL -o "$NVM_INSTALLER" "https://raw.githubusercontent.com/nvm-sh/nvm/$NVM_VERSION/install.sh"
  ACTUAL_SHA256=$(sha256 "$NVM_INSTALLER")
  if [ "$ACTUAL_SHA256" != "$NVM_INSTALL_SHA256" ]; then
    fail "nvm installer not run: SHA-256 $ACTUAL_SHA256, expected $NVM_INSTALL_SHA256"
    exit 1
  fi
  bash "$NVM_INSTALLER"
  ok "nvm installed"
fi

# Load nvm in current shell
# shellcheck source=/dev/null
source "$NVM_DIR/nvm.sh"

# ── Node 24 ──────────────────────────────────────────────────────────────────

CURRENT_NODE=$(node --version 2>/dev/null || echo "none")
MAJOR=$(echo "$CURRENT_NODE" | sed 's/v\([0-9]*\).*/\1/')

if [ "$MAJOR" = "$NODE_VERSION" ]; then
  ok "Node.js $CURRENT_NODE is active (matches $NODE_VERSION)"
else
  warn "Node.js $NODE_VERSION not active (current: $CURRENT_NODE) — installing..."
  nvm install "$NODE_VERSION"
  nvm alias default "$NODE_VERSION"
  nvm use "$NODE_VERSION"
  ok "Node.js $(node --version) is now active"
fi

# ── pnpm ─────────────────────────────────────────────────────────────────────

# Version and hash come from the packageManager field of package.json; corepack checks the hash.
PNPM_SPEC=$(node -p 'require(process.argv[1]).packageManager' "$SCRIPT_DIR/package.json")
PNPM_VERSION=${PNPM_SPEC#pnpm@}
PNPM_VERSION=${PNPM_VERSION%%+*}

if command -v pnpm &>/dev/null; then
  CURRENT_PNPM=$(pnpm_version)
  if [ "$CURRENT_PNPM" = "$PNPM_VERSION" ]; then
    ok "pnpm $CURRENT_PNPM already installed"
  else
    warn "pnpm $CURRENT_PNPM installed, the project pins $PNPM_VERSION (pnpm 10 and later switch to it by themselves here)"
  fi
else
  warn "pnpm not found — installing $PNPM_VERSION via corepack..."
  corepack enable
  corepack prepare "$PNPM_SPEC" --activate
  ok "pnpm $(pnpm_version) installed"
fi

# ── Summary ──────────────────────────────────────────────────────────────────

echo ""
echo "────────────────────────────────────────"
echo "  nvm   $(nvm --version)"
echo "  node  $(node --version)"
echo "  pnpm  $(pnpm_version)"
echo "────────────────────────────────────────"
echo ""
echo "Run:  pnpm install && pnpm dev"
echo ""

# Remind user to reload shell if nvm was just installed
if ! grep -q 'NVM_DIR' "${BASH_PROFILE:-$HOME/.bashrc}" 2>/dev/null || \
   ! grep -q 'NVM_DIR' "$HOME/.bashrc" 2>/dev/null; then
  warn "Reload your shell to make nvm permanent:  source ~/.bashrc"
fi
