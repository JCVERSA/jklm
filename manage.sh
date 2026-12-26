#!/usr/bin/env bash
# ============================================================================
#  BOMBPARTY LIVE — VPS manager
#  Repo : https://github.com/JCVERSA/jklm
#  Usage: bb <command>                 (see: bb help)
#
#  Commands: start | stop | restart | status | logs [-f] | update
#            watchdog [install] | swap | env [list|set|get|unset]
#            doctor | version | help
#
#  The installer exposes this script as the `bb` command
#  (/usr/local/bin/bb or ~/.local/bin/bb), so APP_DIR is
#  resolved through symlinks back to the repository checkout.
# ============================================================================
set -uo pipefail

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
REPO_URL="https://github.com/JCVERSA/jklm"

SRC="${BASH_SOURCE[0]}"
while [ -L "${SRC}" ]; do
  DIR="$(cd "$(dirname "${SRC}")" && pwd)"
  SRC="$(readlink "${SRC}")"
  case "${SRC}" in /*) ;; *) SRC="${DIR}/${SRC}" ;; esac
done
APP_DIR="$(cd "$(dirname "${SRC}")" && pwd)"   # this script lives in the repo root

ENV_FILE="${APP_DIR}/.env"
LOG_FILE="${BOMBPARTY_LOG:-${APP_DIR}/bombparty.log}"
PID_FILE="${APP_DIR}/.bombparty.pid"
WATCHDOG_LOG="${APP_DIR}/bombparty-watchdog.log"
UPDATE_LOCK_DIR="${TMPDIR:-/tmp}/bombparty-update.lock"
UPDATE_LOCK_STALE_MIN=15
WATCHDOG_LOCK_DIR="${TMPDIR:-/tmp}/bombparty-watchdog.lock"
WATCHDOG_LOCK_STALE_MIN=3   # a start (npm + health wait) never takes this long
# Matches BOTH server processes: the tsx shim ("…/.bin/tsx server.ts") and
# the real node child it spawns ("…/tsx/dist/loader.mjs server.ts") — stop
# must signal both directly, not rely on tsx forwarding the TERM.
SERVER_PATTERN="tsx server[.]ts|loader[.]mjs server[.]ts"
# Command name as invoked (bb, bombparty legacy alias, or manage.sh) —
# used in help and hints so messages always match what the user typed.
CMD_NAME="$(basename "$0")"

# Port: .env is the source of truth (the server reads it via dotenv too).
PORT="3000"
if [ -f "${ENV_FILE}" ]; then
  _p="$(grep -E '^[[:space:]]*PORT=' "${ENV_FILE}" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '"'"'"' \r' || true)"
  case "${_p}" in ''|*[!0-9]*) ;; *) PORT="${_p}" ;; esac
fi
export PORT

# ---------------------------------------------------------------------------
# Colors (disabled off TTY, e.g. cron)
# ---------------------------------------------------------------------------
if [ -t 1 ]; then
  C_GREEN=$'\033[1;32m'; C_RED=$'\033[1;31m'; C_YELLOW=$'\033[1;33m'
  C_CYAN=$'\033[1;36m'; C_BOLD=$'\033[1m'; C_RESET=$'\033[0m'
else
  C_GREEN=""; C_RED=""; C_YELLOW=""; C_CYAN=""; C_BOLD=""; C_RESET=""
fi
ok()   { echo "${C_GREEN}✔${C_RESET} $*"; }
ko()   { echo "${C_RED}✘${C_RESET} $*"; }
warn() { echo "${C_YELLOW}⚠${C_RESET} $*"; }
info() { echo "${C_CYAN}ℹ${C_RESET} $*"; }
hdr()  { echo; echo "${C_BOLD}${C_CYAN}═══ $* ═══${C_RESET}"; }
die()  { ko "$*" >&2; exit 1; }

# ---------------------------------------------------------------------------
# Process helpers
# ---------------------------------------------------------------------------
# Only match server processes whose working directory is THIS install, so
# multiple checkouts (or an unrelated app's server.ts) never collide.
server_pids() {
  local p cwd
  for p in $(pgrep -f "${SERVER_PATTERN}" 2>/dev/null); do
    cwd="$(readlink "/proc/${p}/cwd" 2>/dev/null || true)"
    [ "${cwd}" = "${APP_DIR}" ] && echo "${p}"
  done
}

pid_alive() { [ -n "${1:-}" ] && kill -0 "$1" 2>/dev/null; }

running_pid() {
  if [ -f "${PID_FILE}" ]; then
    local p
    p="$(cat "${PID_FILE}" 2>/dev/null || true)"
    if pid_alive "${p}"; then echo "${p}"; return 0; fi
    rm -f "${PID_FILE}"
  fi
  local p
  p="$(server_pids | head -n1)"
  if [ -n "${p}" ]; then echo "${p}"; return 0; fi
  return 1
}

is_running() { running_pid >/dev/null 2>&1; }

health_ok() {
  command -v curl >/dev/null 2>&1 || return 1
  curl -fsS --max-time 3 "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1
}

wait_healthy() {  # $1 = seconds
  local i
  for i in $(seq 1 "${1:-30}"); do
    health_ok && return 0
    sleep 1
  done
  return 1
}

# ---------------------------------------------------------------------------
# Anti-OOM helpers (modeled on nebula-p)
# ---------------------------------------------------------------------------
# Container memory limit in MB (cgroup v2, then v1). Empty when unlimited.
cgroup_max_mb() {
  local limit=""
  if [ -r /sys/fs/cgroup/memory.max ]; then
    limit="$(cat /sys/fs/cgroup/memory.max 2>/dev/null || true)"
    [ "${limit}" = "max" ] && limit=""
  elif [ -r /sys/fs/cgroup/memory/memory.limit_in_bytes ]; then
    limit="$(cat /sys/fs/cgroup/memory/memory.limit_in_bytes 2>/dev/null || true)"
  fi
  case "${limit}" in ''|*[!0-9]*) ;; *) echo $(( limit / 1048576 )) ;; esac
}

# V8 heap cap for the server: ~60% of the container limit (bounded
# 128–1024 MB), or 512 MB when no limit is detectable.
panel_mem_mb() {
  local cg heap
  cg="$(cgroup_max_mb)"
  if [ -n "${cg}" ]; then
    heap=$(( cg * 6 / 10 ))
    [ "${heap}" -lt 128 ] && heap=128
    [ "${heap}" -gt 1024 ] && heap=1024
    echo "${heap}"
  else
    echo 512
  fi
}

# npm install with a capped heap: npm + vite can saturate a small
# container's RAM and OOM-kill the running server mid-update.
npm_install_lowram() {
  (cd "${APP_DIR}" && NODE_OPTIONS="--max-old-space-size=256" npm install --legacy-peer-deps --no-audit --no-fund)
}

# ---------------------------------------------------------------------------
# Commands
# ---------------------------------------------------------------------------
cmd_start() {
  if is_running; then
    ok "BombParty Live is already running (PID $(running_pid))."
    return 0
  fi
  [ -d "${APP_DIR}/node_modules" ] || die "node_modules missing — run the installer or 'npm install' first."
  if [ ! -f "${APP_DIR}/dist/index.html" ]; then
    info "dist/ not built yet — building…"
    (cd "${APP_DIR}" && npm run build) || die "Build failed."
  fi
  [ -f "${ENV_FILE}" ] || warn ".env not found — starting with defaults (PORT=${PORT}). Create one with: ${CMD_NAME} env set APP_URL https://…"
  [ -x "${APP_DIR}/node_modules/.bin/tsx" ] || die "tsx not found in node_modules — run 'npm install' first."

  hdr "Starting BombParty Live"
  info "Dir : ${APP_DIR}"
  info "Port: ${PORT}"
  info "Log : ${LOG_FILE}"
  # Anti-OOM: cap glibc arenas (MALLOC_ARENA_MAX) and the V8 heap
  # (~60% of the container limit) so the server can't balloon into an
  # OOM kill. NODE_OPTIONS is inherited by the node process tsx spawns.
  local heap
  heap="$(panel_mem_mb)"
  info "OOM caps: heap ${heap} MB, MALLOC_ARENA_MAX=2"
  # Detached spawn: the subshell exec()s into tsx itself, so no bash
  # process is left waiting on the server (a lingering parent holds the
  # caller's stdout pipe open and can hang cron/CI/SSH sessions).
  ( cd "${APP_DIR}" && exec env NODE_ENV=production MALLOC_ARENA_MAX=2 \
      NODE_OPTIONS="--max-old-space-size=${heap}" \
      nohup "${APP_DIR}/node_modules/.bin/tsx" server.ts \
      >>"${LOG_FILE}" 2>&1 </dev/null ) &
  echo $! >"${PID_FILE}"
  if wait_healthy 30; then
    ok "BombParty Live is up on http://0.0.0.0:${PORT} (PID $(running_pid))."
    info "Tail logs with: ${CMD_NAME} logs -f"
  else
    ko "Server did not become healthy within 30s — last log lines:"
    tail -n 20 "${LOG_FILE}" 2>/dev/null || true
    return 1
  fi
}

cmd_stop() {
  local pid
  pid="$(running_pid 2>/dev/null || true)"
  if [ -z "${pid}" ]; then
    info "BombParty Live is not running."
    rm -f "${PID_FILE}"
    return 0
  fi
  hdr "Stopping BombParty Live (PID ${pid})"
  kill "${pid}" 2>/dev/null || true
  local i
  for i in $(seq 1 10); do
    pid_alive "${pid}" || break
    sleep 1
  done
  if pid_alive "${pid}"; then
    warn "Still alive after SIGTERM — sending SIGKILL."
    kill -9 "${pid}" 2>/dev/null || true
  fi
  # Clean up any stray server processes (e.g. started manually).
  local stray
  stray="$(server_pids)"
  if [ -n "${stray}" ]; then
    kill ${stray} 2>/dev/null || true
    sleep 1
    stray="$(server_pids)"
    [ -n "${stray}" ] && kill -9 ${stray} 2>/dev/null || true
  fi
  rm -f "${PID_FILE}"
  ok "Stopped."
}

cmd_restart() {
  cmd_stop
  cmd_start
}

cmd_status() {
  hdr "BombParty Live — status"
  if is_running; then
    local pid
    pid="$(running_pid)"
    ok "Running (PID ${pid})"
    if health_ok; then
      ok "Health: http://127.0.0.1:${PORT}/api/health OK"
    else
      warn "Health check failed on port ${PORT}."
    fi
  else
    ko "Not running."
  fi
  info "Dir : ${APP_DIR}"
  info "Port: ${PORT} (from .env)"
  info "Log : ${LOG_FILE}"
  if [ -f "${ENV_FILE}" ]; then
    local app_url
    app_url="$(env_get APP_URL)"
    [ -n "${app_url}" ] && info "APP_URL: ${app_url}" || info "APP_URL: (unset — invite links use the browser origin)"
  fi
}

cmd_logs() {
  [ -f "${LOG_FILE}" ] || die "No log file yet (${LOG_FILE}). Start the server first: ${CMD_NAME} start"
  case "${1:-}" in
    -f|--follow) tail -n 100 -f "${LOG_FILE}" ;;
    *)            tail -n 100 "${LOG_FILE}" ;;
  esac
}

# --- update lock (a watchdog/cron must not restart mid-update) -------------
update_lock_held() {
  [ -d "${UPDATE_LOCK_DIR}" ] || return 1
  local age=$(( ( $(date +%s) - $(stat -c %Y "${UPDATE_LOCK_DIR}" 2>/dev/null || echo 0) ) / 60 ))
  if [ "${age}" -ge "${UPDATE_LOCK_STALE_MIN}" ]; then
    warn "Update lock older than ${UPDATE_LOCK_STALE_MIN} min (interrupted update?) — cleaned."
    rm -rf "${UPDATE_LOCK_DIR}"
    return 1
  fi
  return 0
}
update_lock_acquire() {
  if update_lock_held; then
    die "An update is already in progress (PID $(cat "${UPDATE_LOCK_DIR}/pid" 2>/dev/null || echo '?')) — retry in a few minutes."
  fi
  mkdir -p "${UPDATE_LOCK_DIR}" 2>/dev/null || die "Cannot create update lock (${UPDATE_LOCK_DIR})."
  echo "$$" > "${UPDATE_LOCK_DIR}/pid"
}
update_lock_release() { rm -rf "${UPDATE_LOCK_DIR}" 2>/dev/null || true; }

cmd_update() {
  update_lock_acquire
  trap update_lock_release EXIT
  [ -d "${APP_DIR}/.git" ] || die "${APP_DIR} is not a git checkout — cannot update."
  local cur_branch
  cur_branch="$(git -C "${APP_DIR}" rev-parse --abbrev-ref HEAD 2>/dev/null || echo '?')"
  hdr "Updating BombParty Live (${cur_branch})"
  local dirty
  # Only tracked-file modifications block the update. Untracked runtime
  # files (.env, logs, pid, npm-generated package-lock.json) are normal.
  dirty="$(git -C "${APP_DIR}" status --porcelain --untracked-files=no)"
  [ -z "${dirty}" ] || die "Tracked files have local changes — commit/stash them before updating."
  git -C "${APP_DIR}" pull --ff-only || die "git pull failed."
  info "Installing dependencies (low-RAM, capped heap)…"
  npm_install_lowram || die "npm install failed."
  info "Building…"
  (cd "${APP_DIR}" && npm run build) || die "Build failed."
  if is_running; then
    info "Restarting with the new build…"
    cmd_restart
  else
    ok "Updated. Server was not running — start it with: ${CMD_NAME} start"
  fi
  update_lock_release
  trap - EXIT
}

# --- watchdog (auto-restart, for cron) --------------------------------------
# An OOM kill or crash would otherwise leave the server down until manual
# intervention. Designed for cron (* * * * *): restarts only when the
# server is really down, never two concurrent starts.
cmd_watchdog() {
  case "${1:-}" in
    install) watchdog_install_cron; return ;;
  esac
  if is_running; then
    exit 0
  fi
  if [ -d "${WATCHDOG_LOCK_DIR}" ]; then
    local age=$(( ( $(date +%s) - $(stat -c %Y "${WATCHDOG_LOCK_DIR}" 2>/dev/null || echo 0) ) / 60 ))
    if [ "${age}" -lt "${WATCHDOG_LOCK_STALE_MIN}" ]; then
      exit 0   # another start attempt is already in progress
    fi
    rm -rf "${WATCHDOG_LOCK_DIR}"   # stale lock (dead attempt) — take over
  fi
  mkdir "${WATCHDOG_LOCK_DIR}" 2>/dev/null || exit 0
  trap 'rmdir "${WATCHDOG_LOCK_DIR}" 2>/dev/null' EXIT
  echo "$(date '+%F %T') watchdog: server down — restarting" >> "${WATCHDOG_LOG}"
  cmd_start
}

watchdog_install_cron() {
  command -v crontab >/dev/null 2>&1 || die "crontab not found — install cron (apt install cron) or add the line manually."
  local self line
  self="${APP_DIR}/manage.sh"
  line="* * * * * ${self} watchdog >/dev/null 2>&1"
  if crontab -l 2>/dev/null | grep -Fq "${self} watchdog"; then
    ok "Watchdog cron already installed."
    return 0
  fi
  (crontab -l 2>/dev/null; echo "${line}") | crontab - || die "Failed to install the crontab entry."
  ok "Watchdog cron installed: ${line}"
  info "It checks every minute and restarts the server only if it is down."
}

# --- emergency swap (anti-OOM reserve) --------------------------------------
# Idempotent. Honest about environments that cannot do swap (some
# OpenVZ/LXC containers) — the memory caps in `start` remain the main
# protection there.
cmd_swap() {
  hdr "Emergency swap (512 MB) — anti-OOM"
  if [ "$(id -u)" -ne 0 ]; then die "Run as root (sudo ${CMD_NAME} swap)."; fi
  if swapon --show 2>/dev/null | grep -q .; then
    ok "Swap is already active:"
    swapon --show
    return 0
  fi
  if [ -e /swapfile ]; then
    warn "/swapfile exists but is not active — trying to activate…"
  else
    info "Creating /swapfile (512 MB)…"
    if ! fallocate -l 512M /swapfile 2>/dev/null; then
      info "fallocate unavailable (filesystem?) — falling back to dd…"
      dd if=/dev/zero of=/swapfile bs=1M count=512 status=none || die "Cannot write /swapfile."
    fi
  fi
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null 2>&1 || die "mkswap failed — does the kernel/container support swap?"
  swapon /swapfile 2>/dev/null || die "swapon failed — container without swap (OpenVZ/LXC?). The memory caps in '${CMD_NAME} start' remain the main protection."
  grep -q '^/swapfile' /etc/fstab 2>/dev/null || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  # Low swappiness: swap stays an emergency reserve, not everyday memory.
  if [ -d /etc/sysctl.d ]; then
    grep -q '^vm.swappiness' /etc/sysctl.d/99-bombparty-swap.conf 2>/dev/null \
      || printf 'vm.swappiness=10\nvm.vfs_cache_pressure=50\n' > /etc/sysctl.d/99-bombparty-swap.conf
    sysctl -p /etc/sysctl.d/99-bombparty-swap.conf >/dev/null 2>&1 || true
  fi
  ok "Swap active:"
  swapon --show
  info "Emergency reserve in place — npm/build spikes can no longer OOM-kill the server."
}

# --- env management ---------------------------------------------------------
env_get() {  # $1 = KEY -> value (unquoted) or empty
  [ -f "${ENV_FILE}" ] || return 0
  grep -E "^[[:space:]]*$1=" "${ENV_FILE}" 2>/dev/null | tail -n1 | cut -d= -f2- \
    | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/" || true
}

env_set() {  # $1 = KEY, $2 = VALUE
  local key="$1" value="$2" tmp
  case "${key}" in
    ''|*[!A-Za-z0-9_]*) die "Invalid env key: '${key}' (letters, digits, underscore only)." ;;
  esac
  touch "${ENV_FILE}"
  tmp="$(mktemp)"
  grep -v -E "^[[:space:]]*${key}=" "${ENV_FILE}" >"${tmp}" || true
  printf '%s="%s"\n' "${key}" "${value}" >>"${tmp}"
  mv "${tmp}" "${ENV_FILE}"
  chmod 600 "${ENV_FILE}" 2>/dev/null || true
  ok "${key} set."
  if is_running; then
    info "Restart to apply: ${CMD_NAME} restart"
  fi
}

env_unset() {  # $1 = KEY
  local key="$1" tmp
  [ -f "${ENV_FILE}" ] || die "No .env file."
  grep -q -E "^[[:space:]]*${key}=" "${ENV_FILE}" || die "${key} is not set."
  tmp="$(mktemp)"
  grep -v -E "^[[:space:]]*${key}=" "${ENV_FILE}" >"${tmp}" || true
  mv "${tmp}" "${ENV_FILE}"
  chmod 600 "${ENV_FILE}" 2>/dev/null || true
  ok "${key} removed."
  if is_running; then
    info "Restart to apply: ${CMD_NAME} restart"
  fi
}

is_secret_key() {
  case "$1" in
    *KEY*|*TOKEN*|*SECRET*|*PASSWORD*) return 0 ;;
    *) return 1 ;;
  esac
}

cmd_env() {
  local sub="${1:-list}"
  case "${sub}" in
    list|ls)
      [ -f "${ENV_FILE}" ] || die "No .env file yet — create one with: ${CMD_NAME} env set APP_URL https://…"
      hdr "Environment (${ENV_FILE})"
      grep -E '^[[:space:]]*[A-Za-z_][A-Za-z0-9_]*=' "${ENV_FILE}" | while IFS='=' read -r k _; do
        k="$(printf '%s' "${k}" | tr -d '[:space:]')"
        if is_secret_key "${k}"; then
          printf '  %-20s %s\n' "${k}" '••••••••'
        else
          printf '  %-20s %s\n' "${k}" "$(env_get "${k}")"
        fi
      done
      ;;
    set)
      [ "$#" -ge 3 ] || die "Usage: ${CMD_NAME} env set KEY VALUE   (e.g. ${CMD_NAME} env set APP_URL https://bombparty.example.com)"
      env_set "$2" "$3"
      ;;
    get)
      [ "$#" -ge 2 ] || die "Usage: ${CMD_NAME} env get KEY"
      local v
      v="$(env_get "$2")"
      [ -n "${v}" ] || die "$2 is not set."
      printf '%s\n' "${v}"
      ;;
    unset|del|remove)
      [ "$#" -ge 2 ] || die "Usage: ${CMD_NAME} env unset KEY"
      env_unset "$2"
      ;;
    *)
      die "Unknown env subcommand: ${sub} (list|set|get|unset)"
      ;;
  esac
}

cmd_doctor() {
  hdr "BombParty Live — doctor"
  local fail=0

  if command -v node >/dev/null 2>&1; then
    local nv
    nv="$(node -v)"
    if node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit((a>22||(a===22&&b>=12)||(a===20&&b>=19))?0:1)' 2>/dev/null; then
      ok "Node ${nv} (>= 20.19 / 22.12)"
    else
      ko "Node ${nv} is too old (need >= 20.19 or >= 22.12 for Vite 8)."
      fail=1
    fi
  else
    ko "Node.js not found in PATH."
    fail=1
  fi

  command -v npm >/dev/null 2>&1 && ok "npm $(npm -v)" || { ko "npm not found."; fail=1; }
  command -v git >/dev/null 2>&1 && ok "git $(git --version | awk '{print $3}')" || { ko "git not found (needed for updates)."; fail=1; }
  command -v curl >/dev/null 2>&1 && ok "curl present (health checks)" || warn "curl not found — health checks disabled."

  [ -d "${APP_DIR}/node_modules" ] && ok "node_modules present" || { ko "node_modules missing — run the installer or 'npm install'."; fail=1; }
  [ -f "${APP_DIR}/dist/index.html" ] && ok "Production build present (dist/)" || { ko "dist/ missing — run 'npm run build'."; fail=1; }
  [ -f "${ENV_FILE}" ] && ok ".env present" || warn ".env missing — defaults in use (PORT=${PORT}). Set APP_URL with: ${CMD_NAME} env set APP_URL https://…"
  [ -f "${APP_DIR}/server.ts" ] && ok "server.ts present" || { ko "server.ts missing — checkout looks wrong."; fail=1; }

  if is_running; then
    ok "Server process running (PID $(running_pid))"
    health_ok && ok "Health endpoint OK on port ${PORT}" || { ko "Health endpoint NOT responding on port ${PORT}."; fail=1; }
  else
    info "Server not running — start it with: ${CMD_NAME} start"
  fi

  # --- memory / anti-OOM -----------------------------------------------------
  local cg rss pids
  cg="$(cgroup_max_mb)"
  if [ -n "${cg}" ]; then
    info "Container memory limit: ${cg} MB"
    [ "${cg}" -lt 1024 ] && warn "Small memory container — keep the memory caps from '${CMD_NAME} start' and consider 'sudo ${CMD_NAME} swap' (VPS)."
  else
    info "No container memory limit detected (bare-metal or unlimited)."
  fi
  if [ "$(id -u)" -eq 0 ] && swapon --show 2>/dev/null | grep -q .; then
    ok "Swap active (emergency reserve):"
    swapon --show | sed 's/^/    /'
  else
    info "No swap active (sudo ${CMD_NAME} swap adds a 512 MB reserve on a VPS)."
  fi
  pids="$(server_pids)"
  if [ -n "${pids}" ]; then
    rss="$(ps -o rss= -p "$(echo "${pids}" | tr '\n' ',' | sed 's/,$//')" 2>/dev/null | awk '{s+=$1} END {printf "%.0f", s/1024}')"
    if [ -n "${rss}" ] && [ "${rss}" -gt 0 ] 2>/dev/null; then
      ok "Server RSS: ${rss} MB"
    fi
    for p in ${pids}; do
      if [ -r "/proc/${p}/environ" ] && tr '\0' '\n' < "/proc/${p}/environ" | grep -q '^MALLOC_ARENA_MAX='; then
        ok "MALLOC_ARENA_MAX set on PID ${p} (glibc arena cap active)"
      else
        warn "MALLOC_ARENA_MAX not set on PID ${p} — was the server started with '${CMD_NAME} start'? Caps protect against OOM."
      fi
    done
  fi

  if [ "${fail}" -eq 0 ]; then
    ok "Doctor: nothing blocking."
  else
    ko "Doctor: issues found (see above)."
    return 1
  fi
}

cmd_version() {
  local ver commit branch
  ver="$(node -p "require('${APP_DIR}/package.json').version" 2>/dev/null || echo '?')"
  commit="$(git -C "${APP_DIR}" rev-parse --short HEAD 2>/dev/null || echo '?')"
  branch="$(git -C "${APP_DIR}" rev-parse --abbrev-ref HEAD 2>/dev/null || echo '?')"
  echo "BombParty Live ${ver} (${branch}@${commit})"
}

cmd_help() {
  cat <<EOF
BombParty Live — VPS manager

Usage: ${CMD_NAME} <command> [args]

  start                  Start the server in production mode (background)
  stop                   Stop the server
  restart                Stop then start
  status                 Show running state, port, health and APP_URL
  logs [-f]              Show the last 100 log lines (-f to follow)
  update                 git pull --ff-only, npm install, rebuild, restart
  watchdog               Cron task: restart the server if it is down
  watchdog install       Install the cron entry (checks every minute)
  swap                   Create a 512 MB emergency swap file (root, VPS)
  env list               List .env variables (secrets masked)
  env set KEY VALUE      Set a variable in .env (e.g. APP_URL, PORT)
  env get KEY            Print a variable's value
  env unset KEY          Remove a variable from .env
  doctor                 Check Node, deps, build, .env and health
  version                Show app version and git commit
  help                   This help

Typical first run:
  ${CMD_NAME} env set APP_URL https://bombparty.example.com
  ${CMD_NAME} start
  ${CMD_NAME} status
EOF
}

# ---------------------------------------------------------------------------
# Dispatch
# ---------------------------------------------------------------------------
main() {
  local cmd="${1:-help}"
  shift || true
  case "${cmd}" in
    start)   cmd_start "$@" ;;
    stop)    cmd_stop "$@" ;;
    restart) cmd_restart "$@" ;;
    status)  cmd_status "$@" ;;
    logs)    cmd_logs "$@" ;;
    update)  cmd_update "$@" ;;
    watchdog) cmd_watchdog "$@" ;;
    swap)    cmd_swap "$@" ;;
    env)     cmd_env "$@" ;;
    doctor)  cmd_doctor "$@" ;;
    version) cmd_version "$@" ;;
    help|-h|--help) cmd_help ;;
    *) ko "Unknown command: ${cmd}" >&2; cmd_help; exit 1 ;;
  esac
}

main "$@"
