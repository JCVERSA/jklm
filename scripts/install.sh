#!/bin/sh
# One-shot / re-runnable installer for BombParty Live (jklm).
#
# Direct install (one line):
#   curl -fsSL https://raw.githubusercontent.com/JCVERSA/jklm/arena/ca2819fd-jklm/scripts/install.sh | sh
#
# Or download, inspect, then run:
#   curl -fsSL https://raw.githubusercontent.com/JCVERSA/jklm/arena/ca2819fd-jklm/scripts/install.sh -o /tmp/bombparty-install.sh
#   less /tmp/bombparty-install.sh
#   sh /tmp/bombparty-install.sh [--dir PATH]
#
# It clones (or fast-forward updates) the repository, installs dependencies,
# builds the production bundle, creates .env from .env.example if missing
# (never overwrites it), and exposes the manager as the `bb` command.
# It does NOT start the server — run `bb start` when ready.
set -eu

REPO_URL='https://github.com/JCVERSA/jklm.git'
# Override with JKLM_BRANCH to install from another ref.
BRANCH="${JKLM_BRANCH:-arena/ca2819fd-jklm}"
CMD_NAME='bb'

say()  { printf '%s\n' "$*"; }
warn() { say "WARNING: $*" >&2; }
die()  { say "ERROR: $*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Usage: install.sh [--dir PATH] [--help]

Installs or updates BombParty Live (jklm) in a git clone.
By default: reuses the current directory if it is already a clone of
JCVERSA/jklm, otherwise /root/jklm (root) or ~/jklm (regular user).
EOF
}

INSTALL_DIR=''
while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir)
      [ "$#" -ge 2 ] || die '--dir requires a path.'
      INSTALL_DIR=$2
      shift 2
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *) die "Unknown option: $1 (see --help)." ;;
  esac
done

[ "$(uname -s 2>/dev/null || true)" = Linux ] || die 'This installer targets Linux containers/hosts.'

if [ -z "$INSTALL_DIR" ] && [ -n "${JKLM_INSTALL_DIR:-}" ]; then INSTALL_DIR=$JKLM_INSTALL_DIR; fi
if [ -z "$INSTALL_DIR" ]; then
  if command -v git >/dev/null 2>&1 && git rev-parse --show-toplevel >/dev/null 2>&1; then
    CURRENT_ROOT=$(git rev-parse --show-toplevel 2>/dev/null || true)
    CURRENT_ORIGIN=$(git -C "$CURRENT_ROOT" remote get-url origin 2>/dev/null || true)
    case "$CURRENT_ORIGIN" in
      https://github.com/JCVERSA/jklm.git|https://github.com/JCVERSA/jklm|git@github.com:JCVERSA/jklm.git)
        INSTALL_DIR=$CURRENT_ROOT
        ;;
    esac
  fi
fi
if [ -z "$INSTALL_DIR" ]; then
  if [ "$(id -u)" -eq 0 ]; then INSTALL_DIR=/root/jklm; else INSTALL_DIR=$HOME/jklm; fi
fi
case "$INSTALL_DIR" in
  /*) ;;
  *) INSTALL_DIR=$(pwd)/$INSTALL_DIR ;;
esac

if [ "$(id -u)" -eq 0 ]; then BIN_DIR=/usr/local/bin; else BIN_DIR=$HOME/.local/bin; fi

APT_AVAILABLE=0
if [ "$(id -u)" -eq 0 ] && command -v apt-get >/dev/null 2>&1; then APT_AVAILABLE=1; fi
apt_install() {
  [ "$APT_AVAILABLE" -eq 1 ] || return 1
  DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "$@"
}

if ! command -v curl >/dev/null 2>&1 || ! command -v git >/dev/null 2>&1; then
  [ "$APT_AVAILABLE" -eq 1 ] || die 'curl and git are required; install them with your package manager, then re-run.'
  apt-get update
  apt_install ca-certificates curl git
fi

# Node >= 20.19 / >= 22.12 (Vite 8 requirement). Install Node 22 LTS via
# NodeSource when running as root on Debian/Ubuntu.
node_supported() {
  command -v node >/dev/null 2>&1 || return 1
  node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit((a>22||(a===22&&b>=12)||(a===20&&b>=19))?0:1)' >/dev/null 2>&1
}
if ! node_supported; then
  if [ "$APT_AVAILABLE" -eq 1 ]; then
    say 'Installing Node.js 22 LTS (NodeSource)…'
    apt-get update
    NODE_SETUP=$(mktemp)
    trap 'rm -f "$NODE_SETUP"' EXIT HUP INT TERM
    curl -fsSL https://deb.nodesource.com/setup_22.x -o "$NODE_SETUP"
    sh "$NODE_SETUP"
    rm -f "$NODE_SETUP"
    trap - EXIT HUP INT TERM
    apt_install nodejs
  else
    die 'Node.js >= 20.19 or >= 22.12 is required. On a non-root container, install Node 22 LTS, then re-run.'
  fi
fi
node_supported || die "Node.js $(node -v 2>/dev/null || echo unknown) is too old."
command -v npm >/dev/null 2>&1 || die 'npm not found after the Node.js check.'

say "Install directory: $INSTALL_DIR"
if [ -d "$INSTALL_DIR/.git" ]; then
  ORIGIN=$(git -C "$INSTALL_DIR" remote get-url origin 2>/dev/null || true)
  case "$ORIGIN" in
    https://github.com/JCVERSA/jklm.git|https://github.com/JCVERSA/jklm|git@github.com:JCVERSA/jklm.git) ;;
    *) die "The existing repo in $INSTALL_DIR does not match $REPO_URL; nothing was changed." ;;
  esac
  # Untracked files (.env, logs, pid files) are runtime state, not local
  # modifications — re-running the installer must not require cleaning them.
  DIRTY=$(git -C "$INSTALL_DIR" status --porcelain --untracked-files=no)
  [ -z "$DIRTY" ] || die "The existing clone has local changes; preserve or clean them manually before installing."
  say 'Fast-forward updating the existing clone…'
  git -C "$INSTALL_DIR" pull --ff-only origin "$BRANCH"
elif [ -d "$INSTALL_DIR" ]; then
  if [ -n "$(ls -A "$INSTALL_DIR" 2>/dev/null || true)" ]; then
    die "$INSTALL_DIR exists and is not a git clone of JCVERSA/jklm; nothing was replaced. Choose --dir."
  fi
  rmdir "$INSTALL_DIR"
  git clone --branch "$BRANCH" --depth 1 "$REPO_URL" "$INSTALL_DIR"
else
  mkdir -p "$(dirname "$INSTALL_DIR")"
  git clone --branch "$BRANCH" --depth 1 "$REPO_URL" "$INSTALL_DIR"
fi

[ -f "$INSTALL_DIR/package.json" ] || die 'The clone does not contain package.json.'
[ -f "$INSTALL_DIR/manage.sh" ] || die 'The clone does not contain manage.sh.'
[ -f "$INSTALL_DIR/server.ts" ] || die 'The clone does not contain server.ts.'
chmod 755 "$INSTALL_DIR/manage.sh" "$INSTALL_DIR/scripts/install.sh"

say 'Installing dependencies…'
(cd "$INSTALL_DIR" && npm install --legacy-peer-deps --no-audit --no-fund)

say 'Building the production bundle…'
(cd "$INSTALL_DIR" && npm run build)

if [ ! -f "$INSTALL_DIR/.env" ]; then
  cp "$INSTALL_DIR/.env.example" "$INSTALL_DIR/.env"
  chmod 600 "$INSTALL_DIR/.env" 2>/dev/null || true
  say 'Created .env from .env.example (edit it, or use: bb env set …)'
else
  say '.env already exists — left untouched.'
fi

mkdir -p "$BIN_DIR"
# Migrate: older installs exposed the manager as `bombparty` — the command
# is now `bb`. Remove the old symlink only if it points at THIS checkout.
if [ -L "$BIN_DIR/bombparty" ] && [ "$(readlink -f "$BIN_DIR/bombparty" 2>/dev/null)" = "$(readlink -f "$INSTALL_DIR/manage.sh")" ]; then
  rm -f "$BIN_DIR/bombparty"
  say 'Removed legacy bombparty command (renamed to bb).'
fi
ln -sf "$INSTALL_DIR/manage.sh" "$BIN_DIR/$CMD_NAME"
say "Manager installed: $BIN_DIR/$CMD_NAME"

cat <<EOF

✔ BombParty Live installed in $INSTALL_DIR

Next steps:
  1. Set your public URL (used for invite/share links):
       $CMD_NAME env set APP_URL https://bombparty.example.com
     (optional) Set the local port:
       $CMD_NAME env set PORT 3000
  2. Start the server:
       $CMD_NAME start
  3. Check it:
       $CMD_NAME status
       $CMD_NAME doctor

Point your reverse proxy / Cloudflare Tunnel at http://localhost:3000
(or the PORT you set). The server is NOT started automatically.
EOF
